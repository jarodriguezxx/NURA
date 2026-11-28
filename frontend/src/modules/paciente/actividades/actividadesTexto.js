const ETIQUETAS_ABRIR = {
  Curso: 'Abrir curso',
  Taller: 'Abrir taller',
  Evento: 'Abrir evento',
  Conferencia: 'Abrir conferencia',
}

// Texto de acción para tarjetas de actividades disponibles y vigentes.
export function etiquetaAbrirActividad(tipoPrograma) {
  return ETIQUETAS_ABRIR[String(tipoPrograma || '').trim()] || 'Más información'
}
