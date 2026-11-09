// Datos de ejemplo del panel profesional. Ninguno se persiste; todo es prototipo local.

export function crearAgendaEjemplo() {
  return [
    { id: 'c1', paciente: 'P-03 · Diego S.', cuando: 'Jueves · 10:00', modalidad: 'En línea', estado: 'Pendiente' },
    { id: 'c2', paciente: 'P-05 · Amy T.', cuando: 'Jueves · 11:30', modalidad: 'Presencial', estado: 'Confirmada' },
    { id: 'c3', paciente: 'P-01 · Clara M.', cuando: 'Viernes · 09:00', modalidad: 'En línea', estado: 'Pendiente' },
  ]
}

export function crearDisponibilidadEjemplo() {
  return [
    { id: 'd1', dia: 'Lunes', inicio: '10:00', fin: '13:00', modalidad: 'En línea' },
    { id: 'd2', dia: 'Miércoles', inicio: '16:00', fin: '18:00', modalidad: 'En línea' },
    { id: 'd3', dia: 'Viernes', inicio: '09:00', fin: '12:00', modalidad: 'Presencial' },
  ]
}

export function crearEventosAdmin() {
  return [
    { id: 'e1', tipo: 'Taller en vivo', titulo: 'Mis señales de hambre y saciedad', fecha: '2026-10-28', hora: '18:00', duracion: '50 minutos', modalidad: 'En línea', cupo: 10 },
    { id: 'e2', tipo: 'Plática', titulo: 'Mover la culpa de la mesa', fecha: '2026-11-04', hora: '18:00', duracion: '45 minutos', modalidad: 'En línea', cupo: 10 },
    { id: 'e3', tipo: 'Encuentro', titulo: 'Reencuentro de participantes', fecha: '2026-11-11', hora: '18:30', duracion: '60 minutos', modalidad: 'En línea y presencial', cupo: 10 },
  ]
}

export const TESTIMONIOS_EN_REVISION = [
  {
    id: 't1',
    autor: 'P-02',
    texto: 'Llegué con miedo a la báscula y salí sabiendo escuchar mi hambre. El programa me cambió el trato conmigo misma.',
  },
  {
    id: 't2',
    autor: 'P-06',
    texto: 'El diario me enseñó que mis antojos de noche eran cansancio. Nombrarlo ya me lo quitó encima.',
  },
]

export const TESTIMONIOS_PUBLICADOS_ADMIN = [
  {
    id: 'tp1',
    autor: 'Participante · 2025',
    texto: 'Nadie me pidió una dieta. Aprendí que mis comidas podían ser descanso, no un examen.',
  },
]

export const REPORTES_INICIALES = [
  { id: 'r1', estado: 'En revisión', autor: 'P-05', texto: '“Hoy me costó más seguir el plan, pero sigo intentando con calma.”', motivo: 'Autorreporte: revise si mi texto está bien redactado' },
  { id: 'r2', estado: 'En revisión', autor: 'P-02', texto: '“Comparto un recurso externo que ayuda a dormir mejor.”', motivo: 'Enlace externo no revisado' },
  { id: 'r3', estado: 'En revisión', autor: 'P-03', texto: '“Mi avance semanal y una celebración pequeña con el grupo.”', motivo: 'Mencionó cifras de su seguimiento clínico' },
]
