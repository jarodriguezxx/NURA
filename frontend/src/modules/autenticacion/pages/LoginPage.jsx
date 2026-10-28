import { useState } from 'react'
import { IconAlertCircle, IconArrowLeft, IconArrowRight, IconCheck, IconEye, IconEyeOff, IconHeartHandshake, IconLeaf, IconLock, IconMail } from '@tabler/icons-react'
import GoogleSignIn from '../components/GoogleSignIn.jsx'
import BrandLogo from '../../../components/BrandLogo.jsx'
import '../login.css'

export default function LoginPage({ onLogin, onNavigate, onGoogleSession }) {
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
    setBusy(true)
    setError('')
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

  const wrapClass = 'login-input-wrap' + (error ? ' has-error' : '')

  return <div className="login-page">
    <header className="login-header">
      <a className="login-brand" href="/" onClick={onNavigate} aria-label="NURA, inicio"><BrandLogo decorative /><span>NURA</span></a>
      <a className="login-back" href="/" onClick={onNavigate}><IconArrowLeft size={17} aria-hidden="true" /> Volver al inicio</a>
    </header>

    <main className="login-main">
      <section className="login-welcome" aria-labelledby="login-welcome-title">
        <span className="login-eyebrow"><IconLeaf size={18} aria-hidden="true" /> TU ESPACIO, SIEMPRE CONTIGO</span>
        <h1 id="login-welcome-title">De vuelta<br />a tu<br /><em>espacio seguro.</em></h1>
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
        <h2 id="login-title">Inicia sesión</h2>
        <p className="login-description">Nos alegra verte de nuevo. Retoma tu espacio cuando quieras.</p>
        <p className="login-demo-note">Usa el correo y la contraseña de tu cuenta NURA.</p>

        {error && (
          <div id="login-error" className="login-alert" role="alert">
            <IconAlertCircle size={20} stroke={1.6} aria-hidden="true" />
            <div>
              <strong>No pudimos entrar a tu espacio.</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        <GoogleSignIn onSession={onGoogleSession} onBusyChange={setBusy} disabled={busy} />

        <form className="login-form" onSubmit={submit}>
          <div className="login-field">
            <label htmlFor="login-correo">Correo electrónico</label>
            <div className={wrapClass}>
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
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
                onChange={(event) => { setCorreo(event.target.value); setError('') }}
              />
            </div>
          </div>

          <div className="login-field">
            <label htmlFor="login-password">Contraseña</label>
            <div className={wrapClass}>
              <IconLock size={19} stroke={1.6} aria-hidden="true" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                maxLength={128}
                required
                placeholder="Escribe tu contraseña"
                autoComplete="current-password"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
                onChange={() => setError('')}
              />
              <button
                className="login-password-toggle"
                type="button"
                onClick={() => setShowPassword((previous) => !previous)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
              >
                {showPassword ? <IconEyeOff size={20} /> : <IconEye size={20} />}
              </button>
            </div>
          </div>

          <div className="login-row">
            <label className="login-remember" htmlFor="login-remember">
              <span className="login-remember-slot" aria-hidden="true">
                <input
                  id="login-remember"
                  className="login-remember-box"
                  name="remember"
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                <IconCheck className="login-remember-mark" size={12} stroke={3} />
              </span>
              Recordar mi correo
            </label>
            <a className="login-forgot" href="#recuperar">¿Olvidaste tu contraseña?</a>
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
