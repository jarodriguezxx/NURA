import { ZONA_ETIQUETA, ZONA_HORARIA } from './zonaHoraria.js'

const formato = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: ZONA_HORARIA,
})

export function fechaHoraPago(iso) {
  if (!iso) return ''
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? '' : formato.format(fecha)
}

// Fechas configuradas por la profesional (YYYY-MM-DD) sin desplazar el día al
// interpretarlas como UTC. Se muestra hora explícita: apertura 00:00, cierre 23:59.
export function fechaPagoDia(valor, { hora = '00:00' } = {}) {
  const dia = String(valor || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return ''
  const [y, m, d] = dia.split('-')
  return `${d}/${m}/${y} a las ${hora}`
}

// El servidor devuelve el plazo de esta reserva, incluso si después se edita el curso.
export function avisoReservaPago(nombre, reserva) {
  const limite = fechaHoraPago(reserva.reserva_pago_hasta)
  const inicio = fechaHoraPago(reserva.pago_desde)
  const estado = `${nombre} tiene un lugar reservado y su pago está pendiente.`
  if (!limite) return `${estado} Consulta el plazo en Pendientes de pago.`
  return `${estado}${inicio ? ` Inicio de pagos: ${inicio} (${ZONA_ETIQUETA}).` : ''} Debe enviar su comprobante antes del ${limite} (${ZONA_ETIQUETA}).`
}
