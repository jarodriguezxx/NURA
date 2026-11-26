import { useEffect, useState } from 'react'
import { IconArrowLeft } from '@tabler/icons-react'
import BrandLogo from '../../../components/BrandLogo.jsx'
import { request } from '../../../services/api.js'
import '../login.css'

export default function RecoveryPage({ reset, onNavigate }) {
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!reset) return
    function consumeLink() {
      const next = new URLSearchParams(window.location.hash.slice(1)).get('token')
      if (!next) return
      setToken(next)
      setMessage('')
      setError('')
      window.history.replaceState({}, '', window.location.pathname)
    }
    consumeLink()
    window.addEventListener('hashchange', consumeLink)
    return () => window.removeEventListener('hashchange', consumeLink)
  }, [reset])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setError('')
    if (reset && form.get('password') !== form.get('confirmacion')) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setBusy(true)
    try {
      const result = await request(reset ? '/auth/restablecer' : '/auth/recuperar', {
        method: 'POST', timeoutMs: 30000,
        body: JSON.stringify(reset ? { token, password: form.get('password') } : { correo: form.get('correo').trim() }),
      })
      setMessage(result.mensaje)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  const missing = reset && !/^[A-Za-z0-9_-]{40,128}$/.test(token)
  return <div className="login-page">
    <header className="login-header">
      <a className="login-brand" href="/" onClick={onNavigate}><BrandLogo decorative /><span className="brand-wordmark">Flor de higo<small>Florece desde tu interior</small></span></a>
      <a className="login-back" href="/iniciar-sesion" onClick={onNavigate}><IconArrowLeft size={17} /> Volver al acceso</a>
    </header>
    <main id="main-content" tabIndex={-1} className="recovery-main">
      <section className="login-card" aria-labelledby="recovery-title">
        <p className="login-card-eyebrow">TU CUENTA Flor de higo</p>
        <h1 id="recovery-title" tabIndex={-1}>{reset ? 'Nueva contraseña' : 'Recupera tu acceso'}</h1>
        <p className="login-description">{reset ? 'Elige una contraseña de entre 12 y 128 caracteres.' : 'Escribe el correo de tu cuenta. Te enviaremos un enlace válido durante 20 minutos.'}</p>
        {error && <p role="alert" className="login-alert">{error}</p>}
        {missing && <p role="alert" className="login-alert">Este enlace no es válido. Solicita uno nuevo para recuperar tu acceso.</p>}
        {message ? <div role="status"><p className="login-hint">{message}</p><a className="login-submit recovery-link" href="/iniciar-sesion" onClick={onNavigate}>Volver a iniciar sesión</a></div>
          : !missing && <form className="login-form" onSubmit={submit} aria-busy={busy}>
            {reset ? <>
              <div className="login-field"><label htmlFor="recovery-password">Nueva contraseña</label><div className="login-input-wrap"><input id="recovery-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></div></div>
              <div className="login-field"><label htmlFor="recovery-confirm">Confirma tu contraseña</label><div className="login-input-wrap"><input id="recovery-confirm" name="confirmacion" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></div></div>
            </> : <div className="login-field"><label htmlFor="recovery-email">Correo electrónico</label><div className="login-input-wrap"><input id="recovery-email" name="correo" type="email" autoComplete="email" required maxLength={100} /></div></div>}
            <button className="login-submit" type="submit" disabled={busy}>{busy ? 'Procesando…' : reset ? 'Guardar nueva contraseña' : 'Enviar enlace'}</button>
          </form>}
        {reset && !message && <p className="login-register"><a href="/recuperar-contrasena" onClick={onNavigate}>Solicitar un nuevo enlace</a></p>}
      </section>
    </main>
  </div>
}
