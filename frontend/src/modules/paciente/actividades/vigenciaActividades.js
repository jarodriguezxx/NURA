import { todayKey } from '../agenda/agendaModel.js'

const ZONA_AGENDA = 'America/Mazatlan'

// Una inscripción vigente sigue en curso mientras no esté Cerrada ni haya
// pasado su fecha de fin. Sin fecha de fin se considera en curso.
export function actividadTerminada(actividad, hoy = todayKey(ZONA_AGENDA)) {
  if (actividad?.estado === 'Cerrado') return true
  const fin = String(actividad?.fecha_fin || '').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(fin) && fin < hoy
}
