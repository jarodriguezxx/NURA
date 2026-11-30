// Modelo del calendario del Inicio: agrupa citas, sesiones de actividades y
// pendientes accionables por fecha. Solo lectura; las acciones siguen en Agenda.
import { appointmentDate, dateKey } from '../agenda/agendaModel.js'
import { actividadTerminada } from '../actividades/vigenciaActividades.js'

// Instante (UTC) → clave de fecha en la zona IANA de la agenda. Sin zona se usa el reloj local.
export function zoneDayKey(value, zone) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  if (zone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(date)
      const get = type => parts.find(part => part.type === type)?.value
      const key = `${get('year')}-${get('month')}-${get('day')}`
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return key
    } catch { /* zona desconocida: cae al reloj local */ }
  }
  return dateKey(date)
}

// Comprobantes que la paciente aún puede enviar (misma regla que la agenda).
export function actionablePayments(appointments, zone, now = Date.now()) {
  return (appointments || [])
    .filter(item => item.estado === 'pendiente_pago'
      && ['pendiente', 'reemplazo'].includes(item.estado_pago)
      && (!item.pago_vence || new Date(item.pago_vence).getTime() > now))
    .map(item => ({
      tipo: 'pago',
      id_cita: item.id_cita,
      id_especialista: item.id_especialista,
      estado_pago: item.estado_pago,
      vence: item.pago_vence || null,
      fecha: zoneDayKey(item.pago_vence || item.inicio_utc, zone),
    }))
}

const ESTADOS_PAGO_ACTIVIDAD = new Set(['Pendiente de pago', 'Requiere otro comprobante'])

// Solicitudes de actividades de pago ya aprobadas que aún esperan comprobante.
// El plazo exacto no vive en este listado: se consulta en /pago al renderizar.
export function activityPaymentAlerts(activities) {
  return (activities || [])
    .filter(item => ESTADOS_PAGO_ACTIVIDAD.has(item?.solicitud)
      && item?.estado !== 'Cerrado' && !actividadTerminada(item))
    .map(item => ({
      id: item.id ?? item.id_actividad,
      nombre: item.nombre,
      solicitud: item.solicitud,
      tipo_programa: item.tipo_programa,
      fecha_pago_inicio: item.fecha_pago_inicio || '',
      fecha_pago_fin: item.fecha_pago_fin || '',
    }))
    .filter(item => item.id)
}

// El Inicio es solo un avance: cuatro elementos como máximo, contando juntos
// los avisos de pago y las inscripciones vigentes. «Mis actividades → Vigentes»
// muestra el listado completo sin este corte.
export const LIMITE_RESUMEN_INICIO = 4

export function resumenActividadesInscritas(activities, limite = LIMITE_RESUMEN_INICIO) {
  const vigentes = (activities || [])
    .filter(item => (item?.inscrito || item?.inscrita) && !actividadTerminada(item))
  return {
    visibles: vigentes.slice(0, Math.max(0, limite)),
    total: vigentes.length,
  }
}

// Los avisos de pago tienen prioridad porque piden una acción. Las inscripciones
// completan los lugares que queden hasta el límite del resumen.
export function resumenInicioPaciente(activities, limite = LIMITE_RESUMEN_INICIO) {
  const avisosTodos = activityPaymentAlerts(activities)
  const avisos = avisosTodos.slice(0, Math.max(0, limite))
  const { visibles: inscritas, total: totalInscritas } = resumenActividadesInscritas(
    activities, Math.max(0, limite - avisos.length),
  )
  return {
    avisos,
    inscritas,
    ocultas: (avisosTodos.length - avisos.length) + (totalInscritas - inscritas.length),
  }
}

// Cambios propuestos por la especialista que esperan respuesta de la paciente.
export function actionableChanges(counterproposals, reagendas, zone, now = Date.now()) {
  const vencido = item => !item.solicitud_vence
    || new Date(item.solicitud_vence).getTime() <= now
    || new Date(item.inicio_utc).getTime() <= now
  const list = []
  for (const item of counterproposals || []) {
    if (item.estado !== 'pendiente' || vencido(item)) continue
    list.push({
      tipo: 'cambio', origen: 'contrapropuesta', id: item.id_cita_propuesta,
      id_especialista: item.id_especialista, modalidad: item.modalidad,
      inicio_utc: item.inicio_utc, vence: item.solicitud_vence,
      fecha: zoneDayKey(item.solicitud_vence, zone),
    })
  }
  for (const item of reagendas || []) {
    if (item.solicitante !== 'especialista' || item.estado !== 'pendiente' || vencido(item)) continue
    list.push({
      tipo: 'cambio', origen: 'reagenda', id: item.id_reagenda,
      id_cita_original: item.id_cita_original, modalidad: item.modalidad,
      inicio_utc: item.inicio_utc, vence: item.solicitud_vence,
      fecha: zoneDayKey(item.solicitud_vence, zone),
    })
  }
  return list
}

// Verdadero si el día `today` todavía no tiene registro en el diario.
export function missingDiaryEntry(entries, today) {
  if (!today) return false
  return !(entries || []).some(entry => String(entry.fecha || '').slice(0, 10) === today)
}

// Fechas de inicio/cierre de las actividades publicadas, como eventos de solo lectura.
// Si la actividad ya tiene una sesión en esa fecha, la sesión (con hora y enlace)
// representa mejor el día y no se duplica la marca genérica.
export function activityDateEvents(activities, sessions = [], start = '', end = '', opciones = {}) {
  const { estados = ['Publicado'], requiereInscripcion = true } = opciones
  const conSesion = new Set((sessions || [])
    .filter(sesion => sesion.fecha)
    .map(sesion => `${sesion.id_actividad}|${sesion.fecha}`))
  const eventos = []
  for (const actividad of activities || []) {
    // Solo inscripciones vigentes: el historial cerrado y el catálogo disponible
    // no generan notificaciones en el calendario.
    if (!actividad || !estados.includes(actividad.estado)
      || (requiereInscripcion && !(actividad.inscrito || actividad.inscrita))
      || actividadTerminada(actividad)) continue
    const inicio = String(actividad.fecha_inicio || '').slice(0, 10)
    const fin = String(actividad.fecha_fin || '').slice(0, 10)
    const detalles = inicio && fin && inicio === fin
      ? [{ fecha: inicio, etiqueta: 'Inicio y cierre' }]
      : [
        ...(inicio ? [{ fecha: inicio, etiqueta: 'Inicio' }] : []),
        ...(fin ? [{ fecha: fin, etiqueta: 'Cierre' }] : []),
      ]
    for (const detalle of detalles) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(detalle.fecha)) continue
      if ((start && detalle.fecha < start) || (end && detalle.fecha > end)) continue
      if (conSesion.has(`${actividad.id}|${detalle.fecha}`)) continue
      eventos.push({
        id_actividad: actividad.id ?? actividad.id_actividad,
        nombre: actividad.nombre,
        tipo_programa: actividad.tipo_programa,
        fecha: detalle.fecha,
        etiqueta: detalle.etiqueta,
        inscrito: Boolean(actividad.inscrito || actividad.inscrita),
      })
    }
  }
  return eventos
}

// Mapa fecha (YYYY-MM-DD) → { citas, sesiones, fichas, fechas, pendientes }.
export function buildDayIndex({ citas = [], sesiones = [], fichas = [], fechas = [], pagos = [], cambios = [], diario = false, today = '' }) {
  const index = new Map()
  const day = key => {
    if (!index.has(key)) index.set(key, { citas: [], sesiones: [], fichas: [], fechas: [], pendientes: [] })
    return index.get(key)
  }
  for (const item of citas) {
    if (item.estado === 'cancelada') continue
    const key = appointmentDate(item)
    if (key) day(key).citas.push(item)
  }
  for (const sesion of sesiones || []) {
    if (sesion.fecha) day(sesion.fecha).sesiones.push(sesion)
  }
  for (const ficha of fichas || []) {
    if (ficha.fecha) day(ficha.fecha).fichas.push(ficha)
  }
  for (const fecha of fechas || []) {
    if (fecha.fecha) day(fecha.fecha).fechas.push(fecha)
  }
  for (const pendiente of [...pagos, ...cambios]) {
    if (pendiente.fecha) day(pendiente.fecha).pendientes.push(pendiente)
  }
  if (diario && today) day(today).pendientes.push({ tipo: 'diario', fecha: today })
  return index
}

// Resumen numérico para etiquetas accesibles de la celda.
export function markerCounts(day) {
  return {
    citas: day?.citas?.length || 0,
    sesiones: day?.sesiones?.length || 0,
    fichas: day?.fichas?.length || 0,
    fechas: day?.fechas?.length || 0,
    pendientes: day?.pendientes?.length || 0,
  }
}

// Próxima sesión a partir de `today` (para el detalle de un día vacío).
export function nextSession(sesiones, today) {
  return [...(sesiones || [])]
    .filter(sesion => sesion.fecha && sesion.fecha >= today)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.hora || '').localeCompare(String(b.hora || '')))[0] || null
}
