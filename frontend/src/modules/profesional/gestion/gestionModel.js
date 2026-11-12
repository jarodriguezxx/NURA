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
