import { request } from './api.js'

export const calendarStatus = token => request('/perfil/calendario', {token})
export const activateCalendar = token => request('/perfil/calendario', {token, method: 'POST'})
export const deactivateCalendar = token => request('/perfil/calendario', {token, method: 'DELETE'})
