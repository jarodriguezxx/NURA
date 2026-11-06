import { request } from './api.js'
import { localDateTimeKey } from '../modules/paciente/diario/diarioModel.js'

function local(entry) {
  return { ...entry, fecha: localDateTimeKey(new Date(entry.fecha)) }
}

export async function listDiary(token, offset = 0) {
  const data = await request(`/diario?offset=${offset}`, { token })
  return { ...data, entradas: data.entradas.map(local) }
}

export async function saveDiary(token, entry, solicitud) {
  const { id, ...fields } = entry
  const data = await request(id ? `/diario/${id}/editar` : '/diario', {
    token, method: 'POST', body: JSON.stringify({ ...fields, fecha: new Date(fields.fecha).toISOString(), ...(!id ? { solicitud } : {}) }),
  })
  return local(data)
}

export function deleteDiary(token, id) {
  return request(`/diario/${id}/eliminar`, { token, method: 'POST' })
}
