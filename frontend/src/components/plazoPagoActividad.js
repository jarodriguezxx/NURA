const formato = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mazatlan',
})

export function fechaHoraPago(iso) {
  if (!iso) return ''
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? '' : formato.format(fecha)
}

// Fechas configuradas por la profesional (YYYY-MM-DD) sin desplazar el día al
// interpretarlas como UTC. Se muestra a mediodía local solo para el formato.
const formatoDia = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'UTC' })

export function fechaPagoDia(valor) {
  const dia = String(valor || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return ''
  const fecha = new Date(`${dia}T12:00:00Z`)
  return Number.isNaN(fecha.getTime()) ? '' : formatoDia.format(fecha)
}

// El servidor devuelve el plazo de esta reserva, incluso si después se edita el curso.
export function avisoReservaPago(nombre, reserva) {
  const limite = fechaHoraPago(reserva.reserva_pago_hasta)
  const inicio = fechaHoraPago(reserva.pago_desde)
  const estado = `${nombre} tiene un lugar reservado y su pago está pendiente.`
  if (!limite) return `${estado} Consulta el plazo en Pendientes de pago.`
  return `${estado}${inicio ? ` Inicio de pagos: ${inicio}.` : ''} Debe enviar su comprobante antes del ${limite} (hora de Mazatlán).`
}
