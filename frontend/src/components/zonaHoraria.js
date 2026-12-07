export const ZONA_HORARIA = 'America/Mazatlan'

export const ZONA_ETIQUETA = 'UTC Pacífico (Mazatlán)'

export function formateaFechaHoraZona(value) {
  if (!value) return ''
  const fecha = new Date(value)
  if (Number.isNaN(fecha.getTime())) return ''
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha)
  const get = (type) => partes.find((part) => part.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} a las ${get('hour')}:${get('minute')} · ${ZONA_ETIQUETA}`
}
