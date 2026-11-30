// Modelo del calendario del Inicio para especialistas: agrupa sus citas, sesiones
// de actividades y pendientes accionables por fecha. Solo lectura; la gestión
// continúa en «Agenda y Citas» y «Actividades». Reutiliza el índice y la zona del
// modelo del paciente para que ambas vistas hablen el mismo idioma.
import {
  appointmentDate, isProfessionalAppointmentVisible, isProfessionalRequestVisible,
} from '../../paciente/agenda/agendaModel.js'
import { activityDateEvents, zoneDayKey } from '../../paciente/inicio/inicioModel.js'

export { buildDayIndex, markerCounts, nextSession, zoneDayKey } from '../../paciente/inicio/inicioModel.js'

// Las actividades propias marcan inicio y cierre aunque sean borradores; solo se
// omiten las cerradas, igual que en el calendario de la paciente.
export function activityDateEventsPro(talleres, sesiones, start, end) {
  return activityDateEvents(talleres, sesiones, start, end, {
    estados: ['Borrador', 'Publicado'], requiereInscripcion: false,
  })
}

const nombreDe = (citas, idCita) => (citas || []).find(cita => cita.id_cita === idCita)?.nombre_paciente || null

// Solicitudes de cita por aceptar: pendientes con vencimiento vigente que no son
// propuestas nuestras (contrapropuesta ni reagenda), mismas reglas que Agenda.
export function pendingRequests(citas, counterproposals, reagendas, zone, now = Date.now()) {
  const propuestas = new Set((counterproposals || []).map(item => item.id_cita_propuesta))
  const reagendadas = new Set((reagendas || []).map(item => item.id_cita_propuesta))
  return (citas || [])
    .filter(cita => cita.estado === 'pendiente' && cita.solicitud_vence
      && !propuestas.has(cita.id_cita) && !reagendadas.has(cita.id_cita)
      && isProfessionalAppointmentVisible(cita, now))
    .map(cita => ({
      tipo: 'solicitud',
      id_cita: cita.id_cita,
      nombre_paciente: cita.nombre_paciente || null,
      modalidad: cita.modalidad,
      inicio_utc: cita.inicio_utc,
      vence: cita.solicitud_vence,
      fecha: zoneDayKey(cita.solicitud_vence, zone),
    }))
}

// Reagendas que propusieron los pacientes y esperan nuestra respuesta.
export function incomingReagendas(reagendas, citas, zone, now = Date.now()) {
  return (reagendas || [])
    .filter(item => item.solicitante === 'paciente' && item.estado === 'pendiente'
      && isProfessionalRequestVisible(item, now))
    .map(item => ({
      tipo: 'reagenda',
      id: item.id_reagenda,
      id_cita_original: item.id_cita_original,
      nombre_paciente: nombreDe(citas, item.id_cita_original),
      modalidad: item.modalidad,
      inicio_utc: item.inicio_utc,
      vence: item.solicitud_vence,
      fecha: zoneDayKey(item.solicitud_vence, zone),
    }))
}

// Comprobantes que aún podemos revisar (misma regla que la sección de Agenda).
export function pendingReviews(payments, citas, zone, now = Date.now()) {
  return (payments || [])
    .filter(item => item.estado_pago === 'revision' && item.comprobante_version > 0
      && item.pago_vence && new Date(item.pago_vence).getTime() > now
      && new Date(item.fecha_inicio).getTime() > now)
    .map(item => ({
      tipo: 'comprobante',
      id_cita: item.id_cita,
      nombre_paciente: nombreDe(citas, item.id_cita),
      comprobante_nombre: item.comprobante_nombre || null,
      vence: item.pago_vence,
      fecha: zoneDayKey(item.pago_vence, zone),
    }))
}

// Citas cuya preparación de Meet falló y siguen vigentes: se marcan en su día.
export function meetFailures(citas, zone, now = Date.now()) {
  return (citas || [])
    .filter(cita => cita.meet_preparacion_fallida && new Date(cita.fin_utc).getTime() > now)
    .map(cita => ({
      tipo: 'meet',
      id_cita: cita.id_cita,
      nombre_paciente: cita.nombre_paciente || null,
      modalidad: cita.modalidad,
      fecha: appointmentDate(cita),
    }))
}

// Cambios de franja en curso (informativo): se gestionan en «Mi disponibilidad».
export function franjaChanges(franjas) {
  return (franjas || [])
    .filter(franja => franja.cambio_pendiente)
    .map(franja => ({
      tipo: 'cambio_franja',
      id: franja.id_franja,
      hora: String(franja.hora_inicio || '').slice(0, 5),
      fecha: franja.fecha,
    }))
}

// Solicitudes de ingreso a actividades que esperan respuesta de la profesional.
// Las actividades cerradas no cuentan: ya no admiten nuevas decisiones.
export function pendingWorkshopRequests(talleres) {
  return (talleres || [])
    .filter(taller => taller?.estado !== 'Cerrado')
    .reduce((suma, taller) => suma + (Number(taller.solicitudes) || 0), 0)
}

// El listado trae un conteo sin fecha, así que se muestran como pendiente del día de hoy.
export function workshopRequests(talleres, today) {
  const total = pendingWorkshopRequests(talleres)
  if (!total || !today) return []
  return [{ tipo: 'taller', fecha: today, cantidad: total }]
}

// Comprobantes de pago de actividades por revisar (manuales y automáticos): el
// listado solo trae un conteo sin fecha, así que viven en el día de hoy y abren
// Actividades, donde sí se ve cada comprobante.
export function workshopPaymentReviews(talleres, today) {
  const total = (talleres || [])
    .reduce((suma, taller) => suma + (Number(taller?.comprobantes_pendientes) || 0), 0)
  if (!total || !today) return []
  return [{ tipo: 'pago_taller', fecha: today, cantidad: total }]
}
