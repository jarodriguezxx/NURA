const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

export function precioActividad(centavos) {
  if (centavos == null) return 'Costo por confirmar'
  if (centavos === 0) return 'Gratuita'
  return moneda.format(centavos / 100) + ' MXN por persona'
}
