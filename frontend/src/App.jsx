
import { useEffect, useRef, useState } from 'react'
import { useUnsavedChanges } from './components/UnsavedChanges.jsx'
import HomePage from './modules/inicio/pages/HomePage.jsx'
import LoginPage from './modules/autenticacion/pages/LoginPage.jsx'
import RecoveryPage from './modules/autenticacion/pages/RecoveryPage.jsx'
import RegisterPage from './modules/autenticacion/pages/RegisterPage.jsx'
import Dashboard from './modules/paciente/pages/Dashboard.jsx'
import ProfessionalDashboard from './modules/profesional/pages/ProfessionalDashboard.jsx'
import AdminDashboard from './modules/admin/pages/AdminDashboard.jsx'
import { request } from './services/api.js'
import ThemeProvider from './components/ThemeProvider.jsx'

export default function App() {
  const { requestLeave } = useUnsavedChanges()
  const pathRef = useRef(window.location.pathname)
  const [session, setSession] = useState(null)
  const [path, setPath] = useState(window.location.pathname)
  const previousRoute = useRef({ path, signedIn: false })

  useEffect(() => {
    const syncPath = () => {
      const next = window.location.pathname
      requestLeave(() => { pathRef.current = next; setPath(next) }, () => window.history.pushState({}, '', pathRef.current))
    }
    window.addEventListener('popstate', syncPath)
    return () => window.removeEventListener('popstate', syncPath)
  }, [requestLeave])

  useEffect(() => {
    document.title = path === '/recuperar-contrasena' ? 'NURA · Recuperar acceso' : path === '/restablecer-contrasena' ? 'NURA · Nueva contraseña' : path === '/' ? 'NURA · Nutrir mente y cuerpo' : path === '/registro' ? 'NURA · Crear cuenta' : path === '/mi-espacio' && session ? 'NURA · Mi espacio' : 'NURA · Iniciar sesión'
  }, [path, session])

  useEffect(() => {
    const previous = previousRoute.current
    const signedIn = Boolean(session)
    if (previous.path !== path || previous.signedIn !== signedIn) {
      const heading = document.querySelector('#main-content h1')
      heading?.focus()
    }
    previousRoute.current = { path, signedIn }
  }, [path, session])

  useEffect(() => {
    if (!session) return
    const timer = setTimeout(() => setSession(null), Math.max(0, session.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [session])

  function navigate(next, replace = false) {
    window.history[replace ? 'replaceState' : 'pushState']({}, '', next)
    const pathname = new URL(next, window.location.origin).pathname
    pathRef.current = pathname
    setPath(pathname)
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
    setSession({ profile, health, token: result.access_token, expiresAt: Date.now() + result.expires_in * 1000 })
    const activity = new URLSearchParams(window.location.search).get('actividad')
    const activityId = Number(activity)
    const citaId = Number(new URLSearchParams(window.location.search).get('cita'))
    navigate(Number.isSafeInteger(citaId) && citaId > 0 ? '/mi-espacio?cita=' + citaId : Number.isSafeInteger(activityId) && activityId > 0
      ? '/mi-espacio?actividad=' + activityId : '/mi-espacio', true)
  }

  function logout() {
    requestLeave(() => {
      setSession(null)
      window.location.replace('/iniciar-sesion')
    })
  }

  let page
  if (path === '/') page = <HomePage onNavigate={onNavigate} />
  else if (path === '/recuperar-contrasena' || path === '/restablecer-contrasena') page = <RecoveryPage key={path} reset={path === '/restablecer-contrasena'} onNavigate={onNavigate} />
  else if (path === '/registro') page = <RegisterPage onNavigate={onNavigate} onGoogleSession={completeSession} />
  else if (path === '/mi-espacio' && session) {
    const professional = session.profile.rol === 'Nutrióloga' || session.profile.rol === 'Psicóloga'
    const admin = session.profile.rol === 'Admin'
    page = admin
      ? <AdminDashboard health={session.health} profile={session.profile} token={session.token} onLogout={logout} />
      : professional
        ? <ProfessionalDashboard health={session.health} profile={session.profile} token={session.token} onLogout={logout} />
        : <Dashboard health={session.health} profile={session.profile} token={session.token} onLogout={logout} />
  } else if (path === '/iniciar-sesion' || path === '/mi-espacio') page = <LoginPage onLogin={login} onNavigate={onNavigate} onGoogleSession={completeSession} />
  else page = <main id="main-content" tabIndex={-1} className="home-registration"><h1 tabIndex={-1}>Página no encontrada</h1><a href="/" onClick={onNavigate}>Volver al inicio</a></main>
  return <ThemeProvider enabled={path === '/mi-espacio' && Boolean(session)}>
    <a className="app-skip-link" href="#main-content" onClick={event => {
      event.preventDefault()
      document.getElementById('main-content')?.focus()
    }}>Saltar al contenido principal</a>
    {page}
  </ThemeProvider>
}
