import { request } from './api.js'

export function listFacebookPosts(token, cursor) {
  return request('/api/facebook/posts' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''), { token, timeoutMs: 20000 })
}

export function listFacebookPins(token) {
  return request('/api/facebook/pins', { token })
}

export function setFacebookPin(token, postId, pinned) {
  return request('/api/facebook/pins/' + encodeURIComponent(postId), { token, method: pinned ? 'POST' : 'DELETE', timeoutMs: 20000 })
}
