import { request } from './api.js'
import { agendaZone } from './agenda.js'

// Se envía la pregunta y la zona horaria del navegador (para entender «hoy» y «mañana»).
// El usuario y su rol no se envían: el backend los obtiene a partir del token.
export const askAssistant = (token, pregunta) =>
  request('/api/v1/chat', { method: 'POST', token, timeoutMs: 45000, body: JSON.stringify({ pregunta, zona_horaria: agendaZone() }) })