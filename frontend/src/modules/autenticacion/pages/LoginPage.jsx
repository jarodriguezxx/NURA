import { useEffect, useRef, useState } from 'react'
import { IconAlertCircle, IconArrowLeft, IconArrowRight, IconCheck, IconEye, IconEyeOff, IconHeartHandshake, IconLeaf, IconLock, IconMail } from '@tabler/icons-react'
import GoogleSignIn from '../components/GoogleSignIn.jsx'
import BrandLogo from '../../../components/BrandLogo.jsx'
import '../login.css'

export default function LoginPage({ onLogin, onNavigate, onGoogleSession }) {
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const errorRef = useRef(null)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])
  const [remember, setRemember] = useState(() => {
    try { return Boolean(localStorage.getItem('nura.correo')) } catch { return false }
  })
  const [correo, setCorreo] = useState(() => {
    try { return localStorage.getItem('nura.correo') || '' } catch { return '' }
  })

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const password = new FormData(event.currentTarget).get('password')
    const next = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) next.correo = 'Escribe un correo electrónico válido.'
    if (!password) next.password = 'Escribe tu contraseña.'
    setFieldErrors(next)
    setError('')
    if (Object.keys(next).length) {
      requestAnimationFrame(() => document.getElementById('login-' + Object.keys(next)[0])?.focus())
      return
    }
    setBusy(true)
    try {
      await onLogin(correo, password)
      try {
        if (remember) localStorage.setItem('nura.correo', correo)
        else localStorage.removeItem('nura.correo')
      } catch { /* Login also works when browser storage is unavailable. */ }
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="login-page">
    <header className="login-header">
      <a className="login-brand" href="/" onClick={onNavigate} aria-label="NURA, inicio"><BrandLogo decorative /><span>NURA</span></a>
      <a className="login-back" href="/" onClick={onNavigate}><IconArrowLeft size={17} aria-hidden="true" /> Volver al inicio</a>
    </header>

    <main id="main-content" tabIndex={-1} className="login-main">
      <section className="login-welcome" aria-labelledby="login-welcome-title">
        <div className="login-botanical-art" aria-hidden="true">
          <svg viewBox="0 0 220 280" fill="none" focusable="false">
            <path d="M30 270C72 229 118 177 130 115C138 72 125 36 98 12" stroke="currentColor" strokeWidth="2" />
            <path d="M73 225C47 222 27 205 22 185C43 180 65 193 73 225Z" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.5" />
            <path d="M73 225L31 188" stroke="currentColor" strokeWidth="1.2" />
            <path d="M105 178C78 169 65 148 69 127C91 130 108 150 105 178Z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.5" />
            <path d="M105 178L74 132" stroke="currentColor" strokeWidth="1.2" />
            <path d="M126 127C142 101 164 93 183 102C174 123 152 135 126 127Z" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.5" />
            <path d="M126 127L177 105" stroke="currentColor" strokeWidth="1.2" />
            <path d="M130 91C107 78 99 56 108 37C128 45 140 67 130 91Z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.5" />
            <path d="M130 91L111 43" stroke="currentColor" strokeWidth="1.2" />
            <path d="M61 244C97 239 133 241 169 252" stroke="currentColor" strokeWidth="1" />
          </svg>
        </div>
        <span className="login-eyebrow"><IconLeaf size={18} aria-hidden="true" /> TU ESPACIO, SIEMPRE CONTIGO</span>
        <h2 id="login-welcome-title">De vuelta<br />a tu<br /><em>espacio seguro.</em></h2>
        <p>Tu bienestar no expira: aquí te esperan tus citas, tu registro de bienestar y un acompañamiento humano, sin juicios.</p>
        <div className="login-promise">
          <span><IconHeartHandshake size={30} stroke={1.5} aria-hidden="true" /></span>
          <div><strong>Entrar te toma un momento.</strong><p>Retoma tu ritmo exactamente donde lo dejaste.</p></div>
        </div>
        <div className="login-principles">
          <span><IconCheck size={16} aria-hidden="true" /> Sin juicios</span>
          <span><IconCheck size={16} aria-hidden="true" /> A tu ritmo</span>
          <span><IconCheck size={16} aria-hidden="true" /> Con respeto</span>
        </div>
      </section>

      <section className="login-card" aria-labelledby="login-title">
        <p className="login-card-eyebrow">TU BIENESTAR TE ESPERA</p>
        <h1 id="login-title" tabIndex={-1}>Inicia sesión</h1>
        <p className="login-description">Nos alegra verte de nuevo. Retoma tu espacio cuando quieras.</p>
        <p className="login-demo-note">Usa el correo y la contraseña de tu cuenta NURA.</p>

        {error && (
          <div id="login-error" ref={errorRef} tabIndex={-1} className="login-alert" role="alert" aria-atomic="true">
            <IconAlertCircle size={20} stroke={1.6} aria-hidden="true" />
            <div>
              <strong>No pudimos entrar a tu espacio.</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        <GoogleSignIn onSession={onGoogleSession} onBusyChange={setBusy} disabled={busy} />

        <p className="sr-only" role="status" aria-atomic="true">{busy ? 'Verificando el acceso. Espera un momento.' : ''}</p>
        <form className="login-form" onSubmit={submit} noValidate aria-busy={busy}>
          <div className="login-field">
            <label htmlFor="login-correo">Correo electrónico</label>
            <div className={'login-input-wrap' + (fieldErrors.correo ? ' has-error' : '')}>
              <IconMail size={19} stroke={1.6} aria-hidden="true" />
              <input
                id="login-correo"
                name="email"
                type="email"
                value={correo}
                maxLength={254}
                required
                placeholder="tu.correo@ejemplo.com"
                autoComplete="email"
                aria-invalid={Boolean(fieldErrors.correo)}
                aria-describedby={fieldErrors.correo ? 'login-correo-error' : undefined}
                onChange={(event) => { setCorreo(event.target.value); setError(''); setFieldErrors(previous => ({ ...previous, correo: undefined })) }}
              />
            </div>
          </div>

          {fieldErrors.correo && <p id="login-correo-error" className="login-field-error">{fieldErrors.correo}</p>}

          <div className="login-field">
            <label htmlFor="login-password">Contraseña</label>
            <div className={'login-input-wrap' + (fieldErrors.password ? ' has-error' : '')}>
              <IconLock size={19} stroke={1.6} aria-hidden="true" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                maxLength={128}
                required
                placeholder="Escribe tu contraseña"
                autoComplete="current-password"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                onChange={() => { setError(''); setFieldErrors(previous => ({ ...previous, password: undefined })) }}
              />
              <button
                className="login-password-toggle"
                type="button"
                onClick={() => setShowPassword((previous) => !previous)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
                aria-controls="login-password"
              >
                {showPassword ? <IconEyeOff size={20} aria-hidden="true" /> : <IconEye size={20} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {fieldErrors.password && <p id="login-password-error" className="login-field-error">{fieldErrors.password}</p>}

          <div className="login-row">
            <label className="login-remember" htmlFor="login-remember">
              <span className="login-remember-slot">
                <input
                  id="login-remember"
                  className="login-remember-box"
                  name="remember"
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                <IconCheck aria-hidden="true" className="login-remember-mark" size={12} stroke={3} />
              </span>
              Recordar mi correo
            </label>
            <a className="login-forgot" href="/recuperar-contrasena" onClick={onNavigate}>¿Olvidaste tu contraseña?</a>
          </div>


          <button className="login-submit" type="submit" disabled={busy}>
            {busy ? 'Verificando…' : <>Iniciar sesión <IconArrowRight size={19} aria-hidden="true" /></>}
          </button>
          <p className="login-register">¿Aún no tienes cuenta? <a href="/registro" onClick={onNavigate}>Crea tu cuenta</a></p>
        </form>
        <div className="login-card-footer"><IconLeaf size={16} aria-hidden="true" /><span>Tu bienestar, a tu ritmo.</span></div>
      </section>
    </main>
    <footer className="login-footer">NURA · Un espacio para nutrir mente y cuerpo.</footer>
  </div>
}
