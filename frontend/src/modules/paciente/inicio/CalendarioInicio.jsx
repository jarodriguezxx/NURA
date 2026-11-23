import { useEffect, useState } from 'react'
import { IconArrowRight } from '@tabler/icons-react'
import {
  appointmentTime, displayDeadline, specialtyLabel,
  specialtyType, statusLabel,
} from '../agenda/agendaModel.js'
import { useActivitySessions } from '../../../components/AgendaActivitySessions.jsx'
import CalendarioSeccion, {
  actionLink, cardRow, cardRowPendiente, chipEstado, dotPendiente, dotSesion, hoyDe,
  muted, shortDate, useCalendarioEstado,
} from '../../../components/CalendarioSeccion.jsx'
import { listCounterproposals, listReagendas } from '../../../services/agenda.js'
import { listDiary } from '../../../services/diario.js'
import {
  actionableChanges, actionablePayments, buildDayIndex, markerCounts,
  missingDiaryEntry, nextSession,
} from './inicioModel.js'

const dotCita = {
  nutricion: 'bg-salvia-600',
  psicologia: 'bg-lila-500',
}

// Pendientes accionables (cambios por responder y registro del diario de hoy).
// Se refrescan al volver la ventana y cada 30 segundos, como en Agenda.
function usePendientes(token, zone, today) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    let activo = true
    let solicitando = false
    async function cargar() {
      if (solicitando) return
      solicitando = true
      try {
        const [contra, reagendas, diario] = await Promise.all([
          listCounterproposals(token), listReagendas(token),
          listDiary(token, 0, { desde: today, hasta: today }),
        ])
        if (activo) setResult({
          today,
          cambios: actionableChanges(contra.contrapropuestas, reagendas.reagendas, zone),
          diario: missingDiaryEntry(diario.entradas, today),
          error: '',
        })
      } catch (failure) {
        if (activo) setResult({ today, cambios: [], diario: false, error: failure.message })
      } finally { solicitando = false }
    }
    function visible() { if (document.visibilityState === 'visible') cargar() }
    cargar()
    const interval = window.setInterval(visible, 30000)
    window.addEventListener('focus', visible)
    return () => {
      activo = false
      window.clearInterval(interval)
      window.removeEventListener('focus', visible)
    }
  }, [token, zone, today])

  const actual = result?.today === today ? result : null
  return { cargando: !actual, cambios: actual?.cambios || [], diario: actual?.diario || false, error: actual?.error || '' }
}

function CitaRow({ item, specialists }) {
  const specialist = specialists.find(person => person.id_especialista === item.id_especialista)
  const tipo = specialtyType(specialist?.especialidad)
  return <li className={cardRow}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-[#f1e6ee]">
        <i className={`size-2.5 rounded-full ${dotCita[tipo] || 'bg-lila-500'}`} aria-hidden="true" />
        Consulta de {specialtyLabel(specialist?.especialidad).toLowerCase()}
      </span>
      <span className={chipEstado}>{statusLabel(item.estado)}</span>
    </div>
    <p className={muted + ' mt-1'}>
      {specialist?.nombre || 'Especialista no disponible'} · {appointmentTime(item)} (hora local)
    </p>
  </li>
}

function PendienteRow({ item, specialists, appointments, onGoAgenda, onGoDiary }) {
  if (item.tipo === 'diario') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">Falta registrar tu diario de hoy</p>
      <button type="button" className={actionLink + ' mt-2'} onClick={onGoDiary}>
        Registrar un momento <IconArrowRight size={15} aria-hidden="true" />
      </button>
    </li>
  }
  if (item.tipo === 'pago') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">
        {item.estado_pago === 'reemplazo' ? 'Enviar nuevo comprobante' : 'Comprobante por enviar'}
      </p>
      {item.vence && <p className={muted + ' mt-1'}>La reserva vence {displayDeadline(item.vence)}.</p>}
      <button type="button" className={actionLink + ' mt-2'} onClick={onGoAgenda}>
        Ver en Agenda <IconArrowRight size={15} aria-hidden="true" />
      </button>
    </li>
  }
  const original = item.id_cita_original ? appointments.find(cita => cita.id_cita === item.id_cita_original) : null
  const idEspecialista = item.id_especialista ?? original?.id_especialista
  const specialist = specialists.find(person => person.id_especialista === idEspecialista)
  return <li className={cardRowPendiente}>
    <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">Cambio propuesto por tu especialista</p>
    <p className={muted + ' mt-1'}>
      {specialist?.nombre || 'Tu especialista'} · nueva fecha propuesta {shortDate(item.inicio_utc.slice(0, 10))}
    </p>
    <p className={muted}>Responde antes de {displayDeadline(item.vence)}.</p>
    <button type="button" className={actionLink + ' mt-2'} onClick={onGoAgenda}>
      Ver en Agenda <IconArrowRight size={15} aria-hidden="true" />
    </button>
  </li>
}

export default function CalendarioInicio({
  token, zone, appointments, specialists, loading, error, onRefresh, onGoAgenda, onGoDiary,
}) {
  const today = hoyDe(zone)
  const { month, selected, start, end, changeMonth, selectDay, goToday } = useCalendarioEstado(today)

  const { byDate, error: sessionsError, loading: sessionsLoading } = useActivitySessions(token, start, end)
  const pendientes = usePendientes(token, zone, today)

  const monthSessions = [...byDate.values()].flat()
  const pagos = actionablePayments(appointments, zone)
  const index = buildDayIndex({ citas: appointments, sesiones: monthSessions, pagos, cambios: pendientes.cambios, diario: pendientes.diario, today })
  const counts = markerCounts(index.get(selected))
  const porResponder = pagos.length + pendientes.cambios.length + (pendientes.diario ? 1 : 0)
  const proxima = nextSession(monthSessions, today)

  const notes = []
  if (sessionsLoading && !byDate.size) notes.push('Consultando sesiones de actividades…')
  if (sessionsError) notes.push(sessionsError)
  if (pendientes.cargando) notes.push('Consultando tus pendientes…')
  if (pendientes.error) notes.push(pendientes.error)

  return <CalendarioSeccion
    titulo="Tu calendario"
    descripcion="Tus citas, sesiones de actividades y pendientes en un solo lugar."
    today={today} month={month} selected={selected}
    onChangeMonth={changeMonth} onSelectDay={selectDay} onToday={goToday}
    legend={[
      { color: dotCita.nutricion, label: 'Cita de nutrición' },
      { color: dotCita.psicologia, label: 'Cita de psicología' },
      { color: dotSesion, label: 'Sesión de actividad' },
      { color: dotPendiente, label: 'Pendiente' },
    ]}
    citaDots={cita => dotCita[specialtyType(specialists.find(p => p.id_especialista === cita.id_especialista)?.especialidad)] || 'bg-lila-500'}
    index={index}
    loading={loading} error={error} onRefresh={onRefresh}
    notes={notes}
    renderCita={cita => <CitaRow item={cita} specialists={specialists} />}
    renderPendiente={item => <PendienteRow item={item} specialists={specialists}
      appointments={appointments} onGoAgenda={onGoAgenda} onGoDiary={onGoDiary} />}
    proxima={proxima}
    footer={(counts.citas || counts.pendientes || porResponder > 0)
      ? { label: 'Ver en Agenda', onClick: onGoAgenda } : null}
  />
}
