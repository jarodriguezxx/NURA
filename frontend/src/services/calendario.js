import { request } from './api.js'

export const calendarStatus = token => request('/perfil/calendario', {token})
export const activateCalendar = token => request('/perfil/calendario', {token, method: 'POST'})
export const deactivateCalendar = token => request('/perfil/calendario', {token, method: 'DELETE'})

export const googleCalendarStatus = token => request('/perfil/calendario/google', {token})
export const connectGoogleCalendar = token => request('/perfil/calendario/google/conectar', {token, method:'POST', credentials:'include'})
export const syncGoogleCalendar = token => request('/perfil/calendario/google/sincronizar', {token, method:'POST', timeoutMs:120000})
export const disconnectGoogleCalendar = token => request('/perfil/calendario/google', {token, method:'DELETE'})
