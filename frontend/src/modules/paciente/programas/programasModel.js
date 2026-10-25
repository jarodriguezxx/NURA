// Modelo del programa unificado: cada cohorte integra sus propios cursos (RF-09 + RF-10 en diseño).
// Un paciente puede participar en varias cohortes; cada una guarda su propio avance.

export const CURSOS = {
  'curso-alimentacion': {
    titulo: 'Alimentación consciente',
    descripcion: 'Aprender a escuchar las señales de tu cuerpo sin cuentas ni culpas.',
    lecciones: [
      'Si tu comida hablara, ¿qué te diría?',
      'Hambre fisiológica, emocional y social',
      'Plato tranquilo: el orden no es la ley',
    ],
    duracion: '6 lecciones · 42 min',
  },
  'curso-sueno': {
    titulo: 'Higiene del sueño',
    descripcion: 'Rutinas amables para descansar mejor y cuidar tu energía.',
    lecciones: [
      'Qué te quita el sueño (y no es la caja nocturna)',
      'Ritual de 20 minutos para soltar el día',
      'Cuando despiertas con hambre a media noche',
    ],
    duracion: '5 lecciones · 38 min',
  },
  'curso-autocompasion': {
    titulo: 'Autocompasión sin espejos',
    descripcion: 'Prácticas para tratarte con la amabilidad con la que tratas a los demás.',
    lecciones: [
      'La voz que te habla al despertar',
      'Culpa, vergüenza y comida (soltándolas)',
      'Frases amables para días difíciles',
    ],
    duracion: '7 lecciones · 51 min',
  },
}

// Cohortes de la paciente (puede estar en muchas). Los cursos pertenecen a cada cohorte.
export const MIS_COHORTES = [
  {
    id: 'cohorte-tara',
    nombre: 'Cohorte Tara',
    estado: 'Activa',
    semana: 2,
    totalSemanas: 4,
    integrantes: 9,
    cupoTotal: 10,
    cursos: ['curso-alimentacion', 'curso-sueno'],
    leccionesCompletadas: { 'curso-alimentacion': 1, 'curso-sueno': 0 },
  },
  {
    id: 'cohorte-jade',
    nombre: 'Cohorte Jade',
    estado: 'Completada',
    semana: 4,
    totalSemanas: 4,
    integrantes: 10,
    cupoTotal: 10,
    cursos: ['curso-alimentacion', 'curso-sueno', 'curso-autocompasion'],
    leccionesCompletadas: { 'curso-alimentacion': 3, 'curso-sueno': 3, 'curso-autocompasion': 2 },
  },
]

export const ACTIVIDADES_SEMANA = [
  { dia: 'Lunes', titulo: 'Lección del curso', detalle: 'Higiene del sueño · 12 minutos' },
  { dia: 'Martes', titulo: 'Taller en vivo: mis señales', detalle: 'Con las dos especialistas · 50 minutos' },
  { dia: 'Jueves', titulo: 'Registro del diario', detalle: '3 pasos, a tu ritmo' },
]

// Especialistas que comparten la coordinación del programa (RF-07 en diseño).
export const ESPECIALISTAS_PROGRAMA = [
  {
    id: 'nutricion',
    nombre: 'Nut. Andrea Ruiz',
    funcion: 'Nutrición flexible sin conteos',
    modalidad: 'En línea y presencial',
    dias: ['Lunes 10:00 · 16:00', 'Miércoles 10:00 · 16:00', 'Viernes 10:00'],
    cuando: 'Consulta en 4 pasos o menos: selección, horario, modalidad y confirmación.',
  },
  {
    id: 'psicologia',
    nombre: 'Psic. Valeria Ortiz',
    funcion: 'Psicología de imagen corporal y alimentación emocional',
    modalidad: 'En línea',
    dias: ['Martes 16:00 · 17:00', 'Jueves 16:00 · 17:00'],
    cuando: 'Sesiones de 50 minutos, en línea, seguras y confidenciales.',
  },
]

// Eventos por cohorte (RF-11 en diseño): cada evento pertenece a una cohorte.
export function crearEventosEjemplo(today = new Date()) {
  function fechaEn(days, hora) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    date.setDate(date.getDate() + days)
    return { date: date.toISOString().slice(0, 10), hora }
  }
  const [uno, dos, tres] = [fechaEn(3, '18:00'), fechaEn(10, '18:00'), fechaEn(17, '18:30')]
  return [
    {
      id: 'evento-1',
      cohorte: 'Cohorte Tara',
      tipo: 'Taller en vivo',
      titulo: 'Mis señales de hambre y saciedad',
      cuando: `${uno.date} · ${uno.hora}`,
      duracion: '50 minutos',
      modalidad: 'En línea · Meet',
      cupo: 10,
      inscritos: [
        { nombre: 'Laia Morales', initials: ['L', 'M'] },
        { nombre: 'Sol Márquez', initials: ['S', 'V'] },
        { nombre: 'Mara Emilia', initials: ['M', 'R'] },
        { nombre: 'Nara Zárate', initials: ['N', 'Z'] },
        { nombre: 'Alejandra Franco', initials: ['A', 'F'] },
      ],
      descripcion: 'Práctica guiada junto a las especialistas para reconocer hambre fisiológica, emocional y social. Trae tu diario de la semana.',
    },
    {
      id: 'evento-2',
      cohorte: 'Cohorte Tara',
      tipo: 'Plática',
      titulo: 'Mover la culpa de la mesa',
      cuando: `${dos.date} · ${dos.hora}`,
      duracion: '45 minutos',
      modalidad: 'En línea · Meet',
      cupo: 10,
      inscritos: [
        { nombre: 'Laia Morales', initials: ['L', 'M'] },
        { nombre: 'Nara Zárate', initials: ['N', 'Z'] },
      ],
      descripcion: 'Conversación con la especialista en psicología sobre culpa, juicios y formas amables de hablarnos después de comer.',
    },
    {
      id: 'evento-3',
      cohorte: 'Cohorte Jade',
      tipo: 'Cierre de cohorte',
      titulo: 'Encuentro de egresadas',
      cuando: `${tres.date} · ${tres.hora}`,
      duracion: '60 minutos',
      modalidad: 'En línea y presencial',
      cupo: 10,
      inscritos: [],
      descripcion: 'Reencuentro de la cohorte que ya terminó el programa: testimonios abiertos y continuidad en la comunidad.',
    },
  ]
}
