import { useEffect, useState } from 'react'
import { IconArrowRight } from '@tabler/icons-react'
import { appointmentTime, citasParaCalendario, displayDeadline, statusLabel } from '../../paciente/agenda/agendaModel.js'
import { useActivitySessions } from '../../../components/AgendaActivitySessions.jsx'
import CalendarioSeccion, {
  actionLink, cardRow, cardRowPendiente, chipEstado, dotActividad, dotPendiente, dotSesion, hoyDe,
  muted, shortDate, useCalendarioEstado,
} from '../../../components/CalendarioSeccion.jsx'
import { listAppointmentPayments, listAvailability, listCounterproposals, listReagendas } from '../../../services/agenda.js'
import {
  activityDateEventsPro, buildDayIndex, franjaChanges, incomingReagendas, meetFailures,
  markerCounts, nextSession, pendingReviews, pendingRequests, workshopPaymentReviews, workshopRequests,
} from './inicioModelPro.js'

const dotCita = {
  porAceptar: 'bg-lila-700',
  agendada: 'bg-lila-200',
}

// Pendientes del especialista: solicitudes, reagendas entrantes, comprobantes por
// revisar y cambios de franja del mes visible. Se refrescan cada 30 segundos y al
// volver la ventana, como en Agenda y Citas.
function usePendientes(token, start, end, today) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    let activo = true
    let solicitando = false
    const clave = `${start}|${end}|${today}`
    async function cargar() {
      if (solicitando) return
      solicitando = true
      try {
        const [contra, reagendas, pagos, franjas] = await Promise.all([
          listCounterproposals(token), listReagendas(token),
          listAppointmentPayments(token), listAvailability(token, start, end),
        ])
        if (activo) setResult({
          clave, error: '',
          contrapropuestas: contra.contrapropuestas || [],
          reagendas: reagendas.reagendas || [],
          pagos: pagos.pagos || [],
          franjas: Array.isArray(franjas) ? franjas : [],
        })
      } catch (failure) {
        if (activo) setResult({
          clave, error: failure.message,
          contrapropuestas: [], reagendas: [], pagos: [], franjas: [],
        })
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
  }, [token, start, end, today])

  const clave = `${start}|${end}|${today}`
  const actual = result?.clave === clave ? result : null
  return {
    cargando: !actual,
    error: actual?.error || '',
    contrapropuestas: actual?.contrapropuestas || [],
    reagendas: actual?.reagendas || [],
    pagos: actual?.pagos || [],
    franjas: actual?.franjas || [],
  }
}

function CitaRow({ item, onOpen }) {
  const porAceptar = item.estado === 'pendiente'
  const etiqueta = porAceptar ? 'Solicitud de cita' : `Consulta ${item.modalidad === 'presencial' ? 'presencial' : 'virtual'}`
  return <li className={cardRow}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-[#f1e6ee]">
        <i className={`size-2.5 rounded-full ${porAceptar ? dotCita.porAceptar : dotCita.agendada}`} aria-hidden="true" />
        {onOpen
          ? <button type="button" className="text-left hover:underline" onClick={() => onOpen(item.id_cita)}>{etiqueta}</button>
          : etiqueta}
      </span>
      <span className={chipEstado}>{statusLabel(item.estado)}</span>
    </div>
    <p className={muted + ' mt-1'}>
      {item.nombre_paciente || 'Paciente'} · {appointmentTime(item)} (UTC Pacífico (Mazatlán))
    </p>
  </li>
}

function FechaProRow({ fecha, onOpen }) {
  return <li className={cardRow}>
    <p className="font-semibold text-ink dark:text-[#f1e6ee]">
      <button type="button" className="text-left hover:underline" onClick={() => onOpen(fecha.id_actividad)}>
        {fecha.etiqueta} de {fecha.nombre}
      </button>
    </p>
    <p className={muted + ' mt-1'}>{fecha.tipo_programa} · tu actividad · fecha de la actividad</p>
  </li>
}

function PendienteRow({ item, onGoAgenda, onGoActividades }) {
  const accion = (etiqueta, destino) => <button type="button" className={actionLink + ' mt-2'} onClick={destino}>
    {etiqueta} <IconArrowRight size={15} aria-hidden="true" />
  </button>
  const nombre = item.nombre_paciente || 'Paciente'

  if (item.tipo === 'taller') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">
        {item.cantidad} {item.cantidad === 1 ? 'solicitud' : 'solicitudes'} de taller por revisar
      </p>
      {accion('Ver en Actividades', onGoActividades)}
    </li>
  }

  if (item.tipo === 'pago_taller') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">Pago por revisar</p>
      <p className={muted + ' mt-1'}>
        {item.cantidad} {item.cantidad === 1 ? 'comprobante' : 'comprobantes'} de transferencia de tus actividades.
      </p>
      {accion('Ver en Actividades', onGoActividades)}
    </li>
  }

  if (item.tipo === 'meet') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">No se pudo preparar Meet</p>
      <p className={muted + ' mt-1'}>{nombre} · la cita quedó sin enlace.</p>
      {accion('Ver en Agenda y Citas', onGoAgenda)}
    </li>
  }

  if (item.tipo === 'comprobante') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">Comprobante por revisar</p>
      <p className={muted + ' mt-1'}>{nombre} · {item.comprobante_nombre || 'archivo adjunto'}</p>
      <p className={muted}>La revisión vence {displayDeadline(item.vence)}.</p>
      {accion('Ver en Agenda y Citas', onGoAgenda)}
    </li>
  }

  if (item.tipo === 'reagenda') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">El paciente pide reagendar la cita</p>
      <p className={muted + ' mt-1'}>{nombre}</p>
      <p className={muted}>Responde antes de {displayDeadline(item.vence)}.</p>
      {accion('Ver en Agenda y Citas', onGoAgenda)}
    </li>
  }

  if (item.tipo === 'cambio_franja') {
    return <li className={cardRowPendiente}>
      <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">Cambio de horario en curso</p>
      <p className={muted + ' mt-1'}>Tu franja de {item.hora} espera la respuesta de los pacientes.</p>
      {accion('Ver en Agenda y Citas', onGoAgenda)}
    </li>
  }

  return <li className={cardRowPendiente}>
    <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">Solicitud de cita por aceptar</p>
    <p className={muted + ' mt-1'}>{nombre} · nueva cita el {shortDate(item.fecha)}</p>
    <p className={muted}>Responde antes de {displayDeadline(item.vence)}.</p>
    {accion('Ver en Agenda y Citas', onGoAgenda)}
  </li>
}

export default function CalendarioProfesional({
  token, zone, rol = '', appointments, talleres, loading, error, onRefresh,
  onGoAgenda, onGoActividades, onGoActivity, onGoCita,
}) {
  const today = hoyDe(zone)
  const { month, selected, start, end, changeMonth, selectDay, goToday } = useCalendarioEstado(today)

  const { byDate, error: sessionsError, loading: sessionsLoading } = useActivitySessions(token, start, end)
  const pendientes = usePendientes(token, start, end, today)

  const citasVisibles = citasParaCalendario(appointments, [], rol)
  const monthSessions = [...byDate.values()].flat()
  const solicitudes = pendingRequests(citasVisibles, pendientes.contrapropuestas, pendientes.reagendas, zone)
  const reagendasEntrantes = incomingReagendas(pendientes.reagendas, citasVisibles, zone)
  const comprobantes = citasVisibles.length ? pendingReviews(pendientes.pagos, citasVisibles, zone) : []
  const fallsMeet = meetFailures(citasVisibles, zone)
  const cambiosFranja = franjaChanges(pendientes.franjas)
  const solicitudesTaller = workshopRequests(talleres, today)
  const pagosTaller = workshopPaymentReviews(talleres, today)
  const fechas = activityDateEventsPro(talleres, monthSessions, start, end)

  const agendaPendientes = solicitudes.length + reagendasEntrantes.length + comprobantes.length
    + fallsMeet.length + cambiosFranja.length
  const index = buildDayIndex({
    citas: citasVisibles,
    sesiones: monthSessions,
    fechas,
    pagos: [...solicitudes, ...reagendasEntrantes, ...comprobantes, ...fallsMeet],
    cambios: [...cambiosFranja, ...solicitudesTaller, ...pagosTaller],
    today,
  })
  const counts = markerCounts(index.get(selected))
  const proxima = nextSession(monthSessions, today)

  const notes = []
  if (sessionsLoading && !byDate.size) notes.push('Consultando sesiones de actividades…')
  if (sessionsError) notes.push(sessionsError)
  if (pendientes.cargando) notes.push('Consultando tus pendientes…')
  if (pendientes.error) notes.push(pendientes.error)

  const footer = counts.citas || agendaPendientes
    ? { label: 'Ver en Agenda y Citas', onClick: onGoAgenda }
    : solicitudesTaller.length || pagosTaller.length || fechas.length
      ? { label: 'Ver en Actividades', onClick: onGoActividades }
      : null

  return <CalendarioSeccion
    titulo="Tu calendario"
    descripcion="Tus citas, sesiones de tus actividades y pendientes en un solo lugar."
    today={today} month={month} selected={selected}
    onChangeMonth={changeMonth} onSelectDay={selectDay} onToday={goToday}
    legend={[
      { color: dotCita.porAceptar, label: 'Cita por aceptar' },
      { color: dotCita.agendada, label: 'Cita agendada' },
      { color: dotSesion, label: 'Sesión de actividad' },
      { color: dotActividad, label: 'Fecha de actividad' },
      { color: dotPendiente, label: 'Pendiente' },
    ]}
    citaDots={cita => (cita.estado === 'pendiente' ? dotCita.porAceptar : dotCita.agendada)}
    index={index}
    loading={loading} error={error} onRefresh={onRefresh}
    notes={notes}
    onSesion={sesion => onGoActivity(sesion.id_actividad)}
    renderCita={cita => <CitaRow item={cita} onOpen={onGoCita} />}
    renderFecha={fecha => <FechaProRow fecha={fecha} onOpen={onGoActivity} />}
    renderPendiente={item => <PendienteRow item={item} onGoAgenda={onGoAgenda} onGoActividades={onGoActividades} />}
    proxima={proxima}
    footer={footer}
  />
}
