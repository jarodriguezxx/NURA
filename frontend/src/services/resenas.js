import { request } from './api.js'

export const listPublicReviews = () => request('/resenas')
export const submitReview = (review) => request('/resenas', { method: 'POST', body: JSON.stringify(review) })
export const listPendingReviews = (token) => request('/admin/resenas', { token })
export const moderateReview = (token, id, estado) => request('/admin/resenas/' + id, {
  token, method: 'PATCH', body: JSON.stringify({ estado }),
})
