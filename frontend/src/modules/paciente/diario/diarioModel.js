export const MOMENTOS = [
  'Desayuno',
  'Media mañana / Colación',
  'Comida / Almuerzo',
  'Merienda / Tarde',
  'Cena',
  'Picoteo no planificado / Entre horas',
]

export const EMOCIONES = [
  'Tranquila / En calma',
  'Estrés / Ansiedad',
  'Cansancio / Agotamiento',
  'Aburrimiento',
  'Tristeza / Soledad',
  'Enojo / Frustración',
  'Culpa',
  'Celebración / Alegría',
  'Otro',
]

export const TIPOS_HAMBRE = ['Fisiológica', 'Emocional', 'Visual / Social']

function fechaClave(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function localDateTimeKey(date) {
  return `${fechaClave(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function formatoDia(fecha) {
  const [dia] = fecha.split('T')
  const date = new Date(`${dia}T12:00:00`)
  const now = new Date()
  if (fechaClave(date) === fechaClave(now)) return 'Hoy'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (fechaClave(date) === fechaClave(yesterday)) return 'Ayer'
  return new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
}

export function formatoHora(fecha) {
  return fecha.split('T')[1]
}

export function ordenarEntradas(entries) {
  return [...entries].sort((a, b) => b.fecha.localeCompare(a.fecha))
}

// Example entries for the local demo. Real persistence requires the backend and the database.
export function crearEntradasEjemplo(today = new Date()) {
  function previa(days, time) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    date.setDate(date.getDate() - days)
    return `${fechaClave(date)}T${time}`
  }
  return [
    {
      id: 'ejemplo-hoy',
      fecha: previa(0, '08:05'),
      momento: 'Desayuno',
      lugar: 'En casa, sola, antes de salir a trabajar.',
      comida: 'Un pan con huevo y una taza de café. Comí con calma y sin apuro.',
      hambre: 5,
      tipoHambre: 'Fisiológica',
      emociones: ['Tranquila / En calma'],
      atencion: 4,
      satisfaccion: 7,
      pensamientos: 'Detecté hambre real al despertar. Me gustó acompañar la comida sin pantalla.',
      culpa: 0,
      visibilidad: 'privada',
    },
    {
      id: 'ejemplo-1',
      fecha: previa(1, '14:20'),
      momento: 'Comida / Almuerzo',
      lugar: 'En la cocina, compartiendo con mi familia.',
      comida: 'Sopa de verduras, el guiso de la casa y un postre pequeño.',
      hambre: 6,
      tipoHambre: 'Fisiológica',
      emociones: ['Celebración / Alegría', 'Cansancio / Agotamiento'],
      atencion: 3,
      satisfaccion: 8,
      pensamientos: 'Comí más despacio que ayer. El postre me dio gusto, no miedo.',
      culpa: 1,
      visibilidad: 'comunidad',
    },
    {
      id: 'ejemplo-2',
      fecha: previa(2, '20:45'),
      momento: 'Cena',
      lugar: 'Viendo una serie, en el sillón.',
      comida: 'Tacos con salsa, bastante picante. Comí rápido y sin pausa.',
      hambre: 7,
      tipoHambre: 'Visual / Social',
      emociones: ['Aburrimiento', 'Culpa'],
      atencion: 2,
      satisfaccion: 4,
      pensamientos: 'Llegué con hambre fuerte y comí antes de notar la variedad. Sin juicio: mañana puedo empezar desde donde estoy.',
      culpa: 3,
      visibilidad: 'privada',
    },
    {
      id: 'ejemplo-3',
      fecha: previa(3, '11:10'),
      momento: 'Media mañana / Colación',
      lugar: 'En la oficina, entre juntas.',
      comida: 'Un puñado de nueces y amaranto. Era estrés más que hambre.',
      hambre: 2,
      tipoHambre: 'Emocional',
      emociones: ['Estrés / Ansiedad'],
      atencion: 2,
      satisfaccion: 5,
      pensamientos: 'Reconocer que era ansiedad me ayudó a respirar antes de volver a la junta.',
      culpa: 0,
      visibilidad: 'comunidad',
    },
    {
      id: 'ejemplo-5',
      fecha: previa(5, '16:30'),
      momento: 'Picoteo no planificado / Entre horas',
      lugar: 'En casa, después de una llamada difícil.',
      comida: 'Galletas y un helado pequeño. No era un plan, surgió solo.',
      hambre: 3,
      tipoHambre: 'Emocional',
      emociones: ['Tristeza / Soledad'],
      atencion: 1,
      satisfaccion: 3,
      pensamientos: 'Estaba buscando consuelo más que sabor. Reconocerlo con amabilidad también forma parte del proceso.',
      culpa: 2,
      visibilidad: 'privada',
    },
  ]
}
