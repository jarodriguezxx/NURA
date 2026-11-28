const formato = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mazatlan',
})

export function fechaHoraPago(iso) {
  if (!iso) return ''
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? '' : formato.format(fecha)
}

// El servidor devuelve el plazo de esta reserva, incluso si después se edita el curso.
export function avisoReservaPago(nombre, reserva) {
  const limite = fechaHoraPago(reserva.reserva_pago_hasta)
  const inicio = fechaHoraPago(reserva.pago_desde)
  const estado = `${nombre} tiene un lugar reservado y su pago está pendiente.`
  if (!limite) return `${estado} Consulta el plazo en Pendientes de pago.`
  return `${estado}${inicio ? ` Inicio de pagos: ${inicio}.` : ''} Debe enviar su comprobante antes del ${limite} (hora de Mazatlán).`
}
