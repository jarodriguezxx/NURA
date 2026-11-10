import { request } from './api.js'

export function listFacebookPosts(token) {
  return request('/api/facebook/posts', { token })
}
