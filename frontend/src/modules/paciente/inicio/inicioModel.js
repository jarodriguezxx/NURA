// Modelo del calendario del Inicio: agrupa citas, sesiones de actividades y
// pendientes accionables por fecha. Solo lectura; las acciones siguen en Agenda.
import { appointmentDate, dateKey } from '../agenda/agendaModel.js'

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

// Mapa fecha (YYYY-MM-DD) → { citas, sesiones, pendientes }.
export function buildDayIndex({ citas = [], sesiones = [], pagos = [], cambios = [], diario = false, today = '' }) {
  const index = new Map()
  const day = key => {
    if (!index.has(key)) index.set(key, { citas: [], sesiones: [], pendientes: [] })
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
    pendientes: day?.pendientes?.length || 0,
  }
}

// Próxima sesión a partir de `today` (para el detalle de un día vacío).
export function nextSession(sesiones, today) {
  return [...(sesiones || [])]
    .filter(sesion => sesion.fecha && sesion.fecha >= today)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.hora || '').localeCompare(String(b.hora || '')))[0] || null
}
