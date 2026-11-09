// Expedientes de ejemplo. Las notas clÃ­nicas son ilustrativas y no persisten.
export const PACIENTES_EXPEDIENTE = [
  { clave: 'P-01', nombre: 'Clara M.', inicio: '1 may 2026' },
  { clave: 'P-03', nombre: 'Diego S.', inicio: '1 may 2026' },
  { clave: 'P-05', nombre: 'Amy T.', inicio: '8 may 2026' },
]

export function crearExpedientes() {
  return {
    'P-01': {
      notasNutricion: [
        { fecha: '12 jun 2026', autor: 'Nut. Andrea Ruiz', texto: 'SesiÃ³n de reflexiÃ³n sobre seÃ±ales de saciedad; se acordÃ³ un plan flexible sin conteos.' },
        { fecha: '29 may 2026', autor: 'Nut. Andrea Ruiz', texto: 'Exploramos el hambre emocional nocturna; la paciente la nombra con mÃ¡s claridad.' },
      ],
      notasPsicologia: [
        { fecha: '10 jun 2026', autor: 'Psic. Valeria Ortiz', texto: 'Trabajo emocional sobre imagen corporal; buena respuesta a las prÃ¡cticas de autocompasiÃ³n.' },
      ],
      notasCompartidas: [
        { fecha: '14 jun 2026', autor: 'Nota compartida', texto: 'CoordinaciÃ³n de seguimiento conjunto: avances estables y buena adherencia al programa.' },
      ],
      diario: [
        { fecha: 'Hoy Â· 08:05', momento: 'Desayuno', visibilidad: 'Compartida con el grupo', resumen: 'Hambre fisiolÃ³gica al despertar, desayuno con calma y sin pantalla. SatisfacciÃ³n alta.', emociones: ['Tranquila / En calma'] },
        { fecha: 'Ayer Â· 14:20', momento: 'Comida / Almuerzo', visibilidad: 'Compartida con el grupo', resumen: 'Comida en familia, mÃ¡s despacio que antes; el postre le dio gusto, no miedo.', emociones: ['CelebraciÃ³n / AlegrÃ­a'] },
      ],
      cerrados: [
        { tema: 'Objetivo personal: escuchar mi cuerpo y vivir mis comidas con mÃ¡s calma.' },
      ],
      resumenIA: null,
    },
    'P-03': {
      notasNutricion: [],
      notasPsicologia: [
        { fecha: '11 jun 2026', autor: 'Psic. Valeria Ortiz', texto: 'Antojos nocturnos sin hambre: se practica un ritual de cierre del dÃ­a antes de la merienda.' },
      ],
      notasCompartidas: [],
      diario: [
        { fecha: 'Ayer Â· 21:10', momento: 'Cena', visibilidad: 'Compartida con el grupo', resumen: 'DetectÃ³ antojo emocional por cansancio; eligiÃ³ una infusiÃ³n antes de decidir.', emociones: ['Cansancio / Agotamiento'] },
      ],
      cerrados: [{ tema: 'Objetivo personal: entender la noche sin culparme del antojo.' }],
      resumenIA: null,
    },
    'P-05': {
      notasNutricion: [
        { fecha: '5 jun 2026', autor: 'Nut. Andrea Ruiz', texto: 'Comidas rÃ¡pidas en horarios de oficina; se propuso una pausa de 10 minutos para alimento.' },
      ],
      notasPsicologia: [],
      notasCompartidas: [],
      diario: [{ fecha: 'Hace 2 dÃ­as Â· 13:40', momento: 'Comida / Almuerzo', visibilidad: 'Compartida con el grupo', resumen: 'Pausa de 10 minutos cumplida; empezÃ³ a distinguir prisa de hambre.', emociones: ['Tranquila / En calma'] }],
      cerrados: [{ tema: 'Objetivo personal: hacer pausas reales en la jornada.' }],
      resumenIA: null,
    },
  }
}

export const RESUMEN_IA_EJEMPLO = {
  pregunta: 'Resumen ejecutivo del expediente, el diario compartido y las notas interdisciplinarias.',
  ejemplo: 'Clara muestra mejora sostenida en la identificaciÃ³n de seÃ±ales de saciedad y una relaciÃ³n mÃ¡s amable con el alimento. El diario compartido registra desayunos con mayor presencia y una reducciÃ³n del hambre emocional nocturna. Se sugiere sostener la prÃ¡ctica del registro diario y revisar juntos el objetivo de pausas de 10 minutos en la prÃ³xima sesiÃ³n conjunta.',
}
