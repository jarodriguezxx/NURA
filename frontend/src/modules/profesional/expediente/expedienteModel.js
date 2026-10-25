// Expedientes de ejemplo. Las notas clínicas son ilustrativas y no persisten.
export const PACIENTES_EXPEDIENTE = [
  { clave: 'P-01', nombre: 'Clara M.', cohorte: 'Cohorte Tara', inicio: '1 may 2026' },
  { clave: 'P-03', nombre: 'Diego S.', cohorte: 'Cohorte Tara', inicio: '1 may 2026' },
  { clave: 'P-05', nombre: 'Amy T.', cohorte: 'Cohorte Tara', inicio: '8 may 2026' },
]

export function crearExpedientes() {
  return {
    'P-01': {
      notasNutricion: [
        { fecha: '12 jun 2026', autor: 'Nut. Andrea Ruiz', texto: 'Sesión de reflexión sobre señales de saciedad; se acordó un plan flexible sin conteos.' },
        { fecha: '29 may 2026', autor: 'Nut. Andrea Ruiz', texto: 'Exploramos el hambre emocional nocturna; la paciente la nombra con más claridad.' },
      ],
      notasPsicologia: [
        { fecha: '10 jun 2026', autor: 'Psic. Valeria Ortiz', texto: 'Trabajo emocional sobre imagen corporal; buena respuesta a las prácticas de autocompasión.' },
      ],
      notasCompartidas: [
        { fecha: '14 jun 2026', autor: 'Nota compartida', texto: 'Coordinación de seguimiento conjunto: avances estables y buena adherencia al programa.' },
      ],
      diario: [
        { fecha: 'Hoy · 08:05', momento: 'Desayuno', visibilidad: 'Compartida con mi cohorte', resumen: 'Hambre fisiológica al despertar, desayuno con calma y sin pantalla. Satisfacción alta.', emociones: ['Tranquila / En calma'] },
        { fecha: 'Ayer · 14:20', momento: 'Comida / Almuerzo', visibilidad: 'Compartida con mi cohorte', resumen: 'Comida en familia, más despacio que antes; el postre le dio gusto, no miedo.', emociones: ['Celebración / Alegría'] },
      ],
      cerrados: [
        { tema: 'Objetivo personal: escuchar mi cuerpo y vivir mis comidas con más calma.' },
      ],
      resumenIA: null,
    },
    'P-03': {
      notasNutricion: [],
      notasPsicologia: [
        { fecha: '11 jun 2026', autor: 'Psic. Valeria Ortiz', texto: 'Antojos nocturnos sin hambre: se practica un ritual de cierre del día antes de la merienda.' },
      ],
      notasCompartidas: [],
      diario: [
        { fecha: 'Ayer · 21:10', momento: 'Cena', visibilidad: 'Compartida con mi cohorte', resumen: 'Detectó antojo emocional por cansancio; eligió una infusión antes de decidir.', emociones: ['Cansancio / Agotamiento'] },
      ],
      cerrados: [{ tema: 'Objetivo personal: entender la noche sin culparme del antojo.' }],
      resumenIA: null,
    },
    'P-05': {
      notasNutricion: [
        { fecha: '5 jun 2026', autor: 'Nut. Andrea Ruiz', texto: 'Comidas rápidas en horarios de oficina; se propuso una pausa de 10 minutos para alimento.' },
      ],
      notasPsicologia: [],
      notasCompartidas: [],
      diario: [{ fecha: 'Hace 2 días · 13:40', momento: 'Comida / Almuerzo', visibilidad: 'Compartida con mi cohorte', resumen: 'Pausa de 10 minutos cumplida; empezó a distinguir prisa de hambre.', emociones: ['Tranquila / En calma'] }],
      cerrados: [{ tema: 'Objetivo personal: hacer pausas reales en la jornada.' }],
      resumenIA: null,
    },
  }
}

export const RESUMEN_IA_EJEMPLO = {
  pregunta: 'Resumen ejecutivo del expediente, el diario compartido y las notas interdisciplinarias.',
  ejemplo: 'Clara muestra mejora sostenida en la identificación de señales de saciedad y una relación más amable con el alimento. El diario compartido registra desayunos con mayor presencia y una reducción del hambre emocional nocturna. Se sugiere sostener la práctica del registro diario y revisar juntos el objetivo de pausas de 10 minutos en la próxima sesión conjunta.',
}
