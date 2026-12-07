const FECHA = /^\d{4}-\d{2}-\d{2}$/
const conFecha = valor => FECHA.test(String(valor || '').slice(0, 10))

// Mensajes compartidos por el formulario de creación/edición. Las sesiones son la
// fuente de sus propias fechas; el inicio del curso puede ser independiente.
export function validarFechasPrograma({ mixta, modalidad, sesiones = [], fechaInicio, horaInicio }) {
  if (!sesiones.length) return 'Agrega al menos una fecha para la actividad.'
  if (sesiones.some(sesion => !conFecha(sesion?.fecha))) return 'Asigna una fecha válida a cada sesión.'
  const fechas = sesiones.map(sesion => String(sesion.fecha).slice(0, 10))
  if (new Set(fechas).size !== fechas.length) return 'Asigna una sola modalidad a cada fecha.'
  if (fechaInicio !== undefined) {
    if (!conFecha(fechaInicio)) return 'Selecciona la fecha de inicio del curso.'
    if (fechas.some(fecha => fecha < fechaInicio)) return 'Las sesiones no pueden ser anteriores al inicio del curso.'
  }
  if (horaInicio !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaInicio || '')) return 'Selecciona la hora de inicio del curso.'
    if (sesiones.some(sesion => sesion.fecha === fechaInicio && sesion.hora && sesion.hora < horaInicio)) return 'Una sesión no puede comenzar antes de la hora de inicio del curso.'
  }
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
