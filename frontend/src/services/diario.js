import { request } from './api.js'
import { localDateTimeKey } from '../modules/paciente/diario/diarioModel.js'

function local(entry) {
  return { ...entry, fecha: localDateTimeKey(new Date(entry.fecha)) }
}

function diaryQuery(offset, filters) {
  const query = new URLSearchParams({ offset: String(offset) })
  if (filters.desde) query.set('desde', new Date(filters.desde + 'T00:00:00').toISOString())
  if (filters.hasta) {
    const end = new Date(filters.hasta + 'T00:00:00')
    end.setDate(end.getDate() + 1)
    query.set('hasta', end.toISOString())
  }
  if (filters.momento) query.set('momento', filters.momento)
  return query
}

export async function listDiary(token, offset = 0, filters = {}) {
  const data = await request(`/diario?${diaryQuery(offset, filters)}`, { token })
  return { ...data, entradas: data.entradas.map(local) }
}

export async function saveDiary(token, entry, solicitud) {
  const { id, compartida: _compartida, pacienteNombre: _pacienteNombre, ...fields } = entry
  const data = await request(id ? `/diario/${id}/editar` : '/diario', {
    token, method: 'POST', body: JSON.stringify({ ...fields, fecha: new Date(fields.fecha).toISOString(), ...(!id ? { solicitud } : {}) }),
  })
  return local(data)
}

export function deleteDiary(token, id) {
  return request(`/diario/${id}/eliminar`, { token, method: 'POST' })
}

export function diaryPermissions(token, id) {
  return request(`/diario/${id}/permisos`, { token })
}

export function changeDiaryPermission(token, id, specialist, autorizar) {
  return request(`/diario/${id}/permisos/${specialist}`, { token, method: 'POST', body: JSON.stringify({ autorizar }) })
}

export async function sharedDiary(token, offset = 0, filters = {}, patientId) {
  const query = diaryQuery(offset, filters)
  if (patientId) query.set('paciente', patientId)
  const data = await request(`/especialista/diario?${query}`, { token })
  return { ...data, entradas: data.entradas.map(local) }
}

export async function sharedDiaryDetail(token, id, patientId) {
  return local(await request(`/especialista/diario/${id}${patientId ? `?paciente=${patientId}` : ''}`, { token }))
}
