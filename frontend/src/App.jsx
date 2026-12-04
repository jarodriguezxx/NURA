
import { useEffect, useRef, useState } from 'react'
import { useUnsavedChanges } from './components/UnsavedChanges.jsx'
import HomePage from './modules/inicio/pages/HomePage.jsx'
import LegalPage from './modules/inicio/pages/LegalPage.jsx'
import { legalDocuments } from './modules/inicio/pages/legalContent.js'
import LoginPage from './modules/autenticacion/pages/LoginPage.jsx'
import RecoveryPage from './modules/autenticacion/pages/RecoveryPage.jsx'
import RegisterPage from './modules/autenticacion/pages/RegisterPage.jsx'
import Dashboard from './modules/paciente/pages/Dashboard.jsx'
import ProfessionalDashboard from './modules/profesional/pages/ProfessionalDashboard.jsx'
import AdminDashboard from './modules/admin/pages/AdminDashboard.jsx'
import { request } from './services/api.js'
import { renewSession, subscribeSessionRenewal } from './services/sessionRenewal.js'
import ThemeProvider from './components/ThemeProvider.jsx'

export default function App() {
  const { requestLeave } = useUnsavedChanges()
  const pathRef = useRef(window.location.pathname)
  const [session, setSession] = useState(null)
  const [sessionReady, setSessionReady] = useState(false)
  const activityRequest = useRef(false)
  const lastActivityRenewal = useRef(0)
  const [path, setPath] = useState(window.location.pathname)
  const previousRoute = useRef({ path, signedIn: false })

  useEffect(() => {
    const syncPath = () => {
      const next = window.location.pathname
      if (next === pathRef.current) return
      requestLeave(() => { pathRef.current = next; setPath(next) }, () => window.history.pushState({}, '', pathRef.current))
    }
    window.addEventListener('popstate', syncPath)
    return () => window.removeEventListener('popstate', syncPath)
  }, [requestLeave])

  useEffect(() => {
    document.title = legalDocuments[path] ? 'Flor de higo · ' + legalDocuments[path].title : path === '/recuperar-contrasena' ? 'Flor de higo · Recuperar acceso' : path === '/restablecer-contrasena' ? 'Flor de higo · Nueva contraseña' : path === '/' ? 'Flor de higo · Florece desde tu interior' : path === '/registro' ? 'Flor de higo · Crear cuenta' : path === '/mi-espacio' && session ? 'Flor de higo · Mi espacio' : 'Flor de higo · Iniciar sesión'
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
    let cancelled = false
    request('/session/restore', { method: 'POST' })
      .then(result => { if (!cancelled) return completeSession(result, !legalDocuments[window.location.pathname]) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setSessionReady(true) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => subscribeSessionRenewal(({ previousToken, session: renewed, expired }) => {
    if (!session || session.token !== previousToken) return
    if (expired) {
      setSession(null)
      navigate('/iniciar-sesion', true)
      return
    }
    setSession(current => current?.token === previousToken
      ? { ...current, token: renewed.access_token, expiresAt: Date.now() + renewed.expires_in * 1000 }
      : current)
    lastActivityRenewal.current = Date.now()
  }), [session])

  useEffect(() => {
    if (!session) return
    const renew = async () => {
      if (document.visibilityState !== 'visible' || activityRequest.current ||
          Date.now() - lastActivityRenewal.current < 120_000) return
      activityRequest.current = true
      try {
        await renewSession(session.token)
        lastActivityRenewal.current = Date.now()
      } catch {
        // A network failure is not a revoked session. The expiry timer remains.
      } finally {
        activityRequest.current = false
      }
    }
    const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel', 'focus']
    const onActivity = () => { void renew() }
    activityEvents.forEach(name => window.addEventListener(name, onActivity, { passive: true }))
    return () => activityEvents.forEach(name => window.removeEventListener(name, onActivity))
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

  async function completeSession(result, redirect = true) {
    if (!result?.access_token) return
    const [profile, health] = await Promise.all([
      request('/perfil', { token: result.access_token }), request('/health'),
    ])
    lastActivityRenewal.current = Date.now()
    setSession({ profile, health, token: result.access_token, expiresAt: Date.now() + result.expires_in * 1000 })
    const search = new URLSearchParams(window.location.search)
    const activityId = Number(search.get('actividad'))
    const params = new URLSearchParams()
    const citaId = Number(search.get('cita'))
    if (Number.isSafeInteger(citaId) && citaId > 0) params.set('cita', String(citaId))
    else if (Number.isSafeInteger(activityId) && activityId > 0) params.set('actividad', String(activityId))
    else {
      const section = search.get('seccion')
      if (section) {
        params.set('seccion', section)
        // Conserva la pestaña de Actividades al restaurar la sesión.
        const vista = search.get('vista')
        if (vista) params.set('vista', vista)
      }
    }
    const query = params.toString()
    if (redirect) navigate('/mi-espacio' + (query ? '?' + query : ''), true)
  }

  function logout() {
    requestLeave(() => {
      request('/logout', { method: 'POST' }).finally(() => {
        setSession(null)
        window.location.replace('/iniciar-sesion')
      })
    })
  }

  let page
  if (legalDocuments[path]) page = <LegalPage path={path} onNavigate={onNavigate} />
  else if (!sessionReady) page = <main id="main-content" aria-busy="true" />
  else if (path === '/') page = <HomePage onNavigate={onNavigate} />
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
