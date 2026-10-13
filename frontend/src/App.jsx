import { useState } from 'react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function request(path, options = {}) {
  const response = await fetch(API + path, options)
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Solicitud inválida')
  return data
}

export default function App() {
  const [correo, setCorreo] = useState('demo@nura.com')
  const [password, setPassword] = useState('demo123')
  const [session, setSession] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function login(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { access_token } = await request('/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo, password }),
      })
      const [perfil, health] = await Promise.all([
        request('/perfil', { headers: { Authorization: 'Bearer ' + access_token } }),
        request('/health'),
      ])
      setSession({ perfil, health })
    } catch (err) {
      setError(err instanceof TypeError ? 'No se pudo conectar. Comprueba que el backend esté encendido.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <header><span className="brand">NURA<span>●</span></span><p>Tu bienestar, acompañado.</p></header>
      <section className="card">
        {session ? <>
          <span className="tag">DEMO D3 · CONEXIÓN VERIFICADA</span>
          <h1>Hola, {session.perfil.nombre}</h1>
          <p>{session.perfil.rol} · {session.perfil.correo}</p>
          <ul className="checks">
            <li>✓ React: dashboard renderizado</li>
            <li>✓ {session.health.backend}: /health → {session.health.status}</li>
            <li>✓ JWT: /perfil autorizado con Bearer token</li>
          </ul>
          <p>Demo con usuario en memoria. Próxima integración: PostgreSQL.</p>
          <button onClick={() => setSession(null)}>Cerrar sesión</button>
        </> : <>
          <span className="tag">DEMO TÉCNICA D3</span>
          <h1>Bienvenida a NURA</h1>
          <p>Inicia sesión para acceder a tu espacio de bienestar.</p>
          <form onSubmit={login}>
            <label htmlFor="correo">Correo electrónico</label>
            <input id="correo" type="email" autoComplete="username" value={correo} onChange={e => setCorreo(e.target.value)} required />
            <label htmlFor="password">Contraseña</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
            {error && <p role="alert" className="error">{error}</p>}
            <button disabled={busy}>{busy ? 'Verificando…' : 'Iniciar sesión'}</button>
          </form>
          <small>Usuario demo: demo@nura.com · Contraseña: demo123</small>
        </>}
      </section>
      <footer>Acompañamiento nutricional y psicológico · Prototipo académico</footer>
    </main>
  )
}
