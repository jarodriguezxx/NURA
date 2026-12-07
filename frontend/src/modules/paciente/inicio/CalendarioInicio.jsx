import { useEffect, useMemo, useState } from 'react'
import {
  appointmentTime, citasParaCalendario, displayDeadline, esPsicologia, specialtyLabel,
  specialtyType, statusLabel,
} from '../agenda/agendaModel.js'
import { useActivitySessions } from '../../../components/AgendaActivitySessions.jsx'
import CalendarioSeccion, {
  cardRow, cardRowPendiente, chipEstado, dotActividad, dotFicha, dotPendiente, dotSesion,
  FechaActividadRow, FichaRow, hoyDe, muted, shortDate, useCalendarioEstado,
} from '../../../components/CalendarioSeccion.jsx'
import { listCounterproposals, listReagendas } from '../../../services/agenda.js'
import { listDiary } from '../../../services/diario.js'
import {
  actionableChanges, actionablePayments, activityDateEvents, buildDayIndex, markerCounts,
  missingDiaryEntry, nextSession,
} from './inicioModel.js'

const dotCita = { nutricion: 'bg-salvia-600' }

// Pendientes accionables (cambios por responder y registro del diario de hoy).
// Se refrescan al volver la ventana y cada 30 segundos, como en Agenda.
function usePendientes(token, zone, today, citas, especialistas) {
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
        const psicologos = new Set((especialistas || [])
          .filter(persona => esPsicologia(persona.especialidad))
          .map(persona => String(persona.id_especialista)))
        const citasVisibles = new Set((citas || []).map(cita => String(cita.id_cita)))
        const cambios = actionableChanges(contra.contrapropuestas, reagendas.reagendas, zone)
          .filter(item => {
            if (psicologos.has(String(item.id_especialista || ''))) return false
            if (item.id_cita_original && !citasVisibles.has(String(item.id_cita_original))) return false
            return true
          })
        if (activo) setResult({
          today,
          cambios,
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
  }, [token, zone, today, citas, especialistas])

  const actual = result?.today === today ? result : null
  return { cargando: !actual, cambios: actual?.cambios || [], diario: actual?.diario || false, error: actual?.error || '' }
}

function CitaRow({ item, specialists, onOpen }) {
  const specialist = specialists.find(person => person.id_especialista === item.id_especialista)
  const tipo = specialtyType(specialist?.especialidad)
  return <li className={cardRow}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-[#f1e6ee]">
        <i className={`size-2.5 rounded-full ${dotCita[tipo] || ''}`} aria-hidden="true" />
        <button type="button" className="text-left hover:underline" onClick={() => onOpen?.(item.id_cita)}>
          Consulta de {specialtyLabel(specialist?.especialidad).toLowerCase()}
        </button>
      </span>
      <span className={chipEstado}>{statusLabel(item.estado)}</span>
    </div>
    <p className={muted + ' mt-1'}>
      {specialist?.nombre || 'Especialista no disponible'} · {appointmentTime(item)} (UTC Pacífico (Mazatlán))
    </p>
  </li>
}

function PendienteRow({ item, specialists, appointments, onGoAgenda, onGoDiary, onGoCita }) {
  const titulo = (texto, destino) => <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">
    <button type="button" className="text-left hover:underline" onClick={destino}>{texto}</button>
  </p>
  const destinoCita = () => {
    const id = item.id_cita || item.id_cita_original
    if (id && appointments.some(cita => cita.id_cita === id)) onGoCita?.(id)
    else onGoAgenda?.()
  }
  if (item.tipo === 'diario') {
    return <li className={cardRowPendiente}>
      {titulo('Falta registrar tu diario de hoy', onGoDiary)}
    </li>
  }
  if (item.tipo === 'pago') {
    return <li className={cardRowPendiente}>
      {titulo(item.estado_pago === 'reemplazo' ? 'Enviar nuevo comprobante' : 'Comprobante por enviar', destinoCita)}
      {item.vence && <p className={muted + ' mt-1'}>La reserva vence {displayDeadline(item.vence)}.</p>}
    </li>
  }
  const original = item.id_cita_original ? appointments.find(cita => cita.id_cita === item.id_cita_original) : null
  const idEspecialista = item.id_especialista ?? original?.id_especialista
  const specialist = specialists.find(person => person.id_especialista === idEspecialista)
  return <li className={cardRowPendiente}>
    {titulo('Cambio propuesto por tu especialista', destinoCita)}
    <p className={muted + ' mt-1'}>
      {specialist?.nombre || 'Tu especialista'} · nueva fecha propuesta {shortDate(item.inicio_utc.slice(0, 10))}
    </p>
    <p className={muted}>Responde antes de {displayDeadline(item.vence)}.</p>
  </li>
}

export default function CalendarioInicio({
  token, zone, appointments, specialists, actividades = [], actividadesError = '',
  loading, error, onRefresh, onGoAgenda, onGoDiary, onGoCita, onGoActivity,
}) {
  const today = hoyDe(zone)
  const { month, selected, start, end, changeMonth, selectDay, goToday } = useCalendarioEstado(today)

  const { byDate, fichasByDate, error: sessionsError, loading: sessionsLoading } = useActivitySessions(token, start, end)
  const citasVisibles = useMemo(() => citasParaCalendario(appointments, specialists), [appointments, specialists])
  const pendientes = usePendientes(token, zone, today, citasVisibles, specialists)

  const monthSessions = [...byDate.values()].flat()
  const monthFichas = [...fichasByDate.values()].flat()
  const fechas = activityDateEvents(actividades, monthSessions, start, end)
  const pagos = actionablePayments(citasVisibles, zone)
  const index = buildDayIndex({ citas: citasVisibles, sesiones: monthSessions, fichas: monthFichas, fechas, pagos, cambios: pendientes.cambios, diario: pendientes.diario, today })
  const counts = markerCounts(index.get(selected))
  const porResponder = pagos.length + pendientes.cambios.length + (pendientes.diario ? 1 : 0)
  const proxima = nextSession(monthSessions, today)

  const notes = []
  if (sessionsLoading && !byDate.size) notes.push('Consultando sesiones de actividades…')
  if (sessionsError) notes.push(sessionsError)
  if (actividadesError) notes.push(actividadesError)
  if (pendientes.cargando) notes.push('Consultando tus pendientes…')
  if (pendientes.error) notes.push(pendientes.error)

  return <CalendarioSeccion
    titulo="Tu calendario"
    descripcion="Tus citas, sesiones de actividades y pendientes en un solo lugar."
    today={today} month={month} selected={selected}
    onChangeMonth={changeMonth} onSelectDay={selectDay} onToday={goToday}
    legend={[
      { color: dotCita.nutricion, label: 'Cita de nutrición' },
      { color: dotSesion, label: 'Sesión de actividad' },
      { color: dotFicha, label: 'Ficha abierta' },
      { color: dotActividad, label: 'Fecha de actividad' },
      { color: dotPendiente, label: 'Pendiente' },
    ]}
    citaDots={cita => dotCita[specialtyType(specialists.find(p => p.id_especialista === cita.id_especialista)?.especialidad)]}
    index={index}
    loading={loading} error={error} onRefresh={onRefresh}
    notes={notes}
    onSesion={sesion => onGoActivity?.(sesion.id_actividad)}
    renderCita={cita => <CitaRow item={cita} specialists={specialists} onOpen={onGoCita} />}
    renderFecha={fecha => <FechaActividadRow {...fecha} onOpen={() => onGoActivity?.(fecha.id_actividad)} />}
    renderFicha={ficha => <FichaRow {...ficha} onOpen={() => onGoActivity?.(ficha.id_taller, ficha.id_ficha)} />}
    renderPendiente={item => <PendienteRow item={item} specialists={specialists}
      appointments={citasVisibles} onGoAgenda={onGoAgenda} onGoDiary={onGoDiary} onGoCita={onGoCita} />}
    proxima={proxima}
    footer={(counts.citas || counts.pendientes || porResponder > 0)
      ? { label: 'Ver en Agenda', onClick: onGoAgenda } : null}
  />
}
