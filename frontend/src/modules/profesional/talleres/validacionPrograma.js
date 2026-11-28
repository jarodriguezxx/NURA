const FECHA = /^\d{4}-\d{2}-\d{2}$/
const conFecha = valor => FECHA.test(String(valor || '').slice(0, 10))

// Mensajes compartidos por el formulario de creación/edición. Las sesiones son la
// fuente de las fechas de la actividad, también en modalidad simple.
export function validarFechasPrograma({ mixta, modalidad, sesiones = [] }) {
  if (!sesiones.length) return 'Agrega al menos una fecha para la actividad.'
  if (sesiones.some(sesion => !conFecha(sesion?.fecha))) return 'Asigna una fecha válida a cada sesión.'
  const fechas = sesiones.map(sesion => String(sesion.fecha).slice(0, 10))
  if (new Set(fechas).size !== fechas.length) return 'Asigna una sola modalidad a cada fecha.'
  const modalidades = new Set(sesiones.map(sesion => sesion?.modalidad))
  if (mixta) {
    if (modalidades.size !== 2 || !modalidades.has('En línea') || !modalidades.has('Presencial')) {
      return 'Agrega al menos una fecha en línea y una presencial.'
    }
  } else if ([...modalidades].some(item => item && item !== modalidad)) {
    return 'Las sesiones deben usar la modalidad de la actividad.'
  }
  return ''
}
