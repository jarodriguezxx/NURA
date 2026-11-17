import { request } from './api.js'

const base = '/api/foro/publicaciones'
export const listForumPosts = (token, before) => request(base + (before ? '?antes=' + before : ''), { token })
export const saveForumPost = (token, data, id) => request(base + (id ? '/' + id : ''), {
  token, method: id ? 'PATCH' : 'POST', body: JSON.stringify(data),
})
export const listForumComments = (token, id, after) => request(`${base}/${id}/comentarios` + (after ? '?despues=' + after : ''), { token })
export const sendForumComment = (token, id, texto) => request(`${base}/${id}/comentarios`, {
  token, method: 'POST', body: JSON.stringify({ texto }),
})
export const setForumSupport = (token, id, supported) => request(`${base}/${id}/apoyo`, { token, method: supported ? 'POST' : 'DELETE' })
