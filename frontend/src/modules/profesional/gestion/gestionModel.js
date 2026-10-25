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
    { id: 'e1', cohorte: 'Cohorte Tara', tipo: 'Taller en vivo', titulo: 'Mis señales de hambre y saciedad', fecha: '2026-10-28', hora: '18:00', duracion: '50 minutos', modalidad: 'En línea', cupo: 10 },
    { id: 'e2', cohorte: 'Cohorte Tara', tipo: 'Plática', titulo: 'Mover la culpa de la mesa', fecha: '2026-11-04', hora: '18:00', duracion: '45 minutos', modalidad: 'En línea', cupo: 10 },
    { id: 'e3', cohorte: 'Cohorte Jade', tipo: 'Cierre de cohorte', titulo: 'Encuentro de egresadas', fecha: '2026-11-11', hora: '18:30', duracion: '60 minutos', modalidad: 'En línea y presencial', cupo: 10 },
  ]
}

export function crearCohortesAdmin() {
  return [
    { id: 'co1', nombre: 'Cohorte Tara', integrantes: 9, cupo: 10, semana: 2, totalSemanas: 4, estado: 'Activa', cursos: ['cu1', 'cu2'] },
    { id: 'co2', nombre: 'Cohorte Jade', integrantes: 10, cupo: 10, semana: 4, totalSemanas: 4, estado: 'Cerrando', cursos: ['cu1', 'cu2', 'cu3'] },
    { id: 'co3', nombre: 'Cohorte Nube', integrantes: 3, cupo: 10, semana: 1, totalSemanas: 4, estado: 'Inscripción', cursos: ['cu1'] },
  ]
}

export function crearCursosAdmin() {
  return [
    { id: 'cu1', titulo: 'Alimentación consciente', descripcion: 'Escuchar las señales del cuerpo sin cuentas ni culpas.', lecciones: 6, estado: 'Publicado', cohortes: ['co1', 'co2', 'co3'] },
    { id: 'cu2', titulo: 'Higiene del sueño', descripcion: 'Rutinas amables para descansar mejor.', lecciones: 5, estado: 'Borrador', cohortes: ['co1', 'co2'] },
    { id: 'cu3', titulo: 'Autocompasión sin espejos', descripcion: 'Prácticas de amabilidad contigo.', lecciones: 7, estado: 'Publicado', cohortes: ['co2'] },
  ]
}

// Estadísticas por cohorte (diseño ilustrativo): la cohorte integra los cursos (avance de lecciones) y los eventos.
export function crearEstadisticasCohorte() {
  return {
    co1: {
      participacion: 8, // activas esta semana de 9 inscritas
      citasAgendadas: 7, citasAtendidas: 6,
      talleresInscritos: 19, talleresAsistidos: 15,
      registrosDiario: 6,
      cursos: [
        { curso: 'Alimentación consciente', completadas: 23, total: 54, personasActivas: 7 },
        { curso: 'Higiene del sueño', completadas: 6, total: 45, personasActivas: 3 },
      ],
      nota: 'Amy tiene 3 lecciones por llegar; quizá revisarlo con calma en la próxima sesión.',
    },
    co2: {
      participacion: 9,
      citasAgendadas: 11, citasAtendidas: 10,
      talleresInscritos: 26, talleresAsistidos: 24,
      registrosDiario: 8,
      cursos: [
        { curso: 'Alimentación consciente', completadas: 58, total: 60, personasActivas: 9 },
        { curso: 'Higiene del sueño', completadas: 50, total: 50, personasActivas: 9 },
        { curso: 'Autocompasión sin espejos', completadas: 31, total: 70, personasActivas: 6 },
      ],
      nota: 'Dos compañeras aún no ven la última lección de Autocompasión; se puede retomar en la próxima sesión.',
    },
    co3: {
      participacion: 2,
      citasAgendadas: 2, citasAtendidas: 1,
      talleresInscritos: 3, talleresAsistidos: 2,
      registrosDiario: 1,
      cursos: [
        { curso: 'Alimentación consciente', completadas: 4, total: 18, personasActivas: 2 },
      ],
      nota: 'Cohorte en inscripción: 3 de 10 cupos llenos; si se estanca, se acompaña junto con la siguiente cohorte.',
    },
  }
}

export const TESTIMONIOS_EN_REVISION = [
  {
    id: 't1',
    autor: 'P-02 · Cohorte Jade',
    texto: 'Llegué con miedo a la báscula y salí sabiendo escuchar mi hambre. El programa me cambió el trato conmigo misma.',
  },
  {
    id: 't2',
    autor: 'P-06 · Cohorte Tara',
    texto: 'El diario me enseñó que mis antojos de noche eran cansancio. Nombrarlo ya me lo quitó encima.',
  },
]

export const TESTIMONIOS_PUBLICADOS_ADMIN = [
  {
    id: 'tp1',
    autor: 'Alumna de la cohorte Jade · 2025',
    texto: 'Nadie me pidió una dieta. Aprendí que mis comidas podían ser descanso, no un examen.',
  },
]

export const REPORTES_INICIALES = [
  { id: 'r1', estado: 'En revisión', autor: 'P-05 · Cohorte Tara', texto: '“Hoy me costó más seguir el plan, pero sigo intentando con calma.”', motivo: 'Autorreporte: revise si mi texto está bien redactado' },
  { id: 'r2', estado: 'En revisión', autor: 'P-02 · Cohorte Jade', texto: '“Comparto un recurso externo que ayuda a dormir mejor.”', motivo: 'Enlace externo no revisado' },
  { id: 'r3', estado: 'En revisión', autor: 'P-03 · Cohorte Tara', texto: '“Mi avance semanal y una celebración pequeña con el grupo.”', motivo: 'Mencionó cifras de su seguimiento clínico' },
]
