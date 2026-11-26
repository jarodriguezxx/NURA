// Etiqueta neutra del muro privado de la comunidad (RF-15).
export const GRUPO = {
  nombre: 'Flor de higo',
  integrantes: 9,
}

// Publicaciones de ejemplo para el muro privado de la comunidad.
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
      texto: 'Cociné los guisos de la casa con la receta del taller y fue más placentero que apurarme con un sándwich frente a la laptop. Se los recomiendo de corazón.',
      apoyos: 8,
      apoyado: true,
      comentarios: [
        { autor: 'Nut. Andrea Ruiz', cuando: 'Hace 3 días · 18:15', texto: 'Qué gusto leer esto. Cuidar el tiempo de la cocina también es cuidar el gusto, sin dobleces.' },
      ],
    },
  ]
}
