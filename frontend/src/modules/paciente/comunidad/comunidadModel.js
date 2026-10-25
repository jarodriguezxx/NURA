export const COHORTE = {
  nombre: 'Cohorte Tara',
  semana: 2,
  totalSemanas: 4,
  integrantes: 9,
}

// Publicaciones de ejemplo para el muro privado de la cohorte activa (RF-15).
export function crearPublicacionesEjemplo() {
  return [
    {
      id: 'publicacion-1',
      autor: 'Sol',
      initials: ['S', 'M'],
      cuando: 'Hoy · 09:12',
      etiqueta: 'Compartió un logro',
      texto: 'Hoy me mostré hambre fisiológica y comí sin prisa. Hace un año esto me parecía imposible; hoy solo fue un desayuno tranquilo. Gracias por leerme.',
      apoyos: 6,
      apoyado: false,
      comentarios: [
        { autor: 'Laia', cuando: 'Hoy · 09:40', texto: 'Qué bonito leerte así. También estoy aprendiendo a distinguir mi hambre de mi prisa.' },
      ],
    },
    {
      id: 'publicacion-2',
      autor: 'Laia',
      initials: ['L', 'G'],
      cuando: 'Ayer · 19:03',
      etiqueta: 'Busca apoyo',
      texto: 'Me cuesta la noche: los antojos llegan sin hambre. Escribo esto sin juicios para soltarlo. ¿Qué hacen cuando sienten eso?',
      apoyos: 9,
      apoyado: true,
      comentarios: [
        { autor: 'Sol', cuando: 'Ayer · 19:31', texto: 'A veces encendo una vela y escribo en el diario. A veces solo dejo que pase y me acompaño.' },
        { autor: 'Psic. Valeria Ortiz', cuando: 'Ayer · 20:00', texto: 'Laia, recordémoslo en la sesión de jueves. Nombrar el momento ya es trabajo, y no estás sola en él.' },
      ],
    },
    {
      id: 'publicacion-3',
      autor: 'Mara Emilia',
      initials: ['M', 'E'],
      cuando: 'Hace 2 días · 08:27',
      etiqueta: 'Reflexión del taller',
      texto: 'El taller de la semana me dejó una frase: yo no soy un cuerpo que se arregla; soy una vida que se cuida. La dejé pegada en mi espejo.',
      apoyos: 12,
      apoyado: false,
      comentarios: [],
    },
    {
      id: 'publicacion-4',
      autor: 'Nara',
      initials: ['N', 'Z'],
      cuando: 'Hace 3 días · 16:52',
      etiqueta: 'Comida compartida',
      texto: 'Cociné los guisos de la casa con la receta del curso y fue más placentero que apurarme con un sándwich frente a la laptop. Se los recomiendo de corazón.',
      apoyos: 8,
      apoyado: true,
      comentarios: [
        { autor: 'Nut. Andrea Ruiz', cuando: 'Hace 3 días · 18:15', texto: 'Qué gusto leer esto. Cuidar el tiempo de la cocina también es cuidar el gusto, sin dobleces.' },
      ],
    },
  ]
}

// Testimonios ya publicados con aprobación previa de las especialistas (RF-17).
export const TESTIMONIOS_PUBLICADOS = [
  {
    id: 'testimonio-1',
    autor: 'Alumna de la cohorte Jade · 2025',
    texto: 'Llegué buscando una dieta y me encontré con un espacio donde nadie me pidió una báscula. Aprendí que mis comidas podían ser descanso, no un examen.',
  },
  {
    id: 'testimonio-2',
    autor: 'Alumna de la cohorte Jade · 2025',
    texto: 'La psicóloga me ayudó a separar mi cuerpo de mi historia, y la nutrióloga a entender mi hambre sin miedo. Juntas hacen algo que ninguna sola podría.',
  },
]
