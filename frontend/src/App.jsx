import { useEffect, useState } from 'react'
import LoginPage from './modules/autenticacion/pages/LoginPage.jsx'
import Dashboard from './modules/paciente/pages/Dashboard.jsx'
import { request } from './services/api.js'

export default function App() {
  const [session, setSession] = useState(null)
  useEffect(() => {
    if (!session) return
    const remaining = session.expiresAt - Date.now()
    const timer = setTimeout(() => setSession(null), Math.max(0, remaining))
    return () => clearTimeout(timer)
  }, [session])

  async function login(correo, password) {
    const result = await request('/login', { method: 'POST', body: JSON.stringify({ correo, password }) })
    const [profile, health] = await Promise.all([
      request('/perfil', { token: result.access_token }), request('/health'),
    ])
    setSession({ profile, health, expiresAt: Date.now() + result.expires_in * 1000 })
  }
  return session
    ? <Dashboard health={session.health} profile={session.profile} onLogout={() => setSession(null)} />
    : <LoginPage onLogin={login} />
}
