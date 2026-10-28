import { useEffect, useState } from 'react'
import HomePage from './modules/inicio/pages/HomePage.jsx'
import LoginPage from './modules/autenticacion/pages/LoginPage.jsx'
import RegisterPage from './modules/autenticacion/pages/RegisterPage.jsx'
import Dashboard from './modules/paciente/pages/Dashboard.jsx'
import ProfessionalDashboard from './modules/profesional/pages/ProfessionalDashboard.jsx'
import { request } from './services/api.js'

export default function App() {
  const [session, setSession] = useState(null)
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const syncPath = () => setPath(window.location.pathname)
    window.addEventListener('popstate', syncPath)
    return () => window.removeEventListener('popstate', syncPath)
  }, [])

  useEffect(() => {
    document.title = path === '/' ? 'NURA · Nutrir mente y cuerpo' : path === '/registro' ? 'NURA · Crear cuenta' : path === '/mi-espacio' && session ? 'NURA · Mi espacio' : 'NURA · Iniciar sesión'
  }, [path, session])

  useEffect(() => {
    if (!session) return
    const timer = setTimeout(() => setSession(null), Math.max(0, session.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [session])

  function navigate(next, replace = false) {
    window.history[replace ? 'replaceState' : 'pushState']({}, '', next)
    setPath(next)
    window.scrollTo(0, 0)
  }

  function onNavigate(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(event.currentTarget.getAttribute('href'))
  }

  async function login(correo, password) {
    const result = await request('/login', { method: 'POST', body: JSON.stringify({ correo, password }) })
    await completeSession(result)
  }

  async function completeSession(result) {
    const [profile, health] = await Promise.all([
      request('/perfil', { token: result.access_token }), request('/health'),
    ])
    setSession({ profile, health, expiresAt: Date.now() + result.expires_in * 1000 })
    navigate('/mi-espacio', true)
  }

  function logout() {
    setSession(null)
    navigate('/iniciar-sesion', true)
  }

  if (path === '/') return <HomePage onNavigate={onNavigate} />
  if (path === '/registro') return <RegisterPage onNavigate={onNavigate} onGoogleSession={completeSession} />
  if (path === '/mi-espacio' && session) {
    const professional = session.profile.rol === 'Nutrióloga' || session.profile.rol === 'Psicóloga'
    return professional
      ? <ProfessionalDashboard health={session.health} profile={session.profile} onLogout={logout} />
      : <Dashboard health={session.health} profile={session.profile} onLogout={logout} />
  }
  if (path === '/iniciar-sesion' || path === '/mi-espacio') return <LoginPage onLogin={login} onNavigate={onNavigate} onGoogleSession={completeSession} />
  return <main className="home-registration"><h1>Página no encontrada</h1><a href="/" onClick={onNavigate}>Volver al inicio</a></main>
}
