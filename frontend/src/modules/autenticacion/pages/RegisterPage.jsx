import { useEffect, useRef, useState } from 'react'
import { IconArrowLeft, IconArrowRight, IconCheck, IconEye, IconEyeOff, IconHeartHandshake, IconLeaf, IconLock, IconMail, IconUser } from '@tabler/icons-react'
import { request } from '../../../services/api.js'
import GoogleSignIn from '../components/GoogleSignIn.jsx'
import BrandLogo from '../../../components/BrandLogo.jsx'
import '../register.css'
import LoginBotanical from '../components/LoginBotanical.jsx'

const initialValues = { nombre: '', correo: '', password: '', confirmacion: '' }

export default function RegisterPage({ onNavigate, onGoogleSession }) {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [visible, setVisible] = useState(false)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const resultRef = useRef(null)
  useEffect(() => {
    if (failure || preview) resultRef.current?.focus()
  }, [failure, preview])

  function change(event) {
    const { name, value } = event.target
    setValues((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
    setPreview(false)
    setFailure('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setFailure('')
    const next = {}
    if (values.nombre.trim().length < 2) next.nombre = 'Escribe tu nombre completo.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.correo.trim())) next.correo = 'Escribe un correo electrónico válido.'
    if (values.password.length < 12) next.password = 'Usa al menos 12 caracteres.'
    if (!values.confirmacion || values.confirmacion !== values.password) next.confirmacion = 'Las contraseñas deben coincidir.'
    setErrors(next)
    if (Object.keys(next).length) {
      requestAnimationFrame(() => document.getElementById('register-' + Object.keys(next)[0])?.focus())
      setPreview(false)
      return
    }
    setBusy(true)
    try {
      await request('/registro', { method: 'POST', body: JSON.stringify({ nombre: values.nombre.trim(), correo: values.correo.trim(), password: values.password }) })
      setValues(initialValues)
      setPreview(true)
    } catch (error) {
      setFailure(error.message)
    } finally {
      setBusy(false)
    }
  }

  const fields = [
    { name: 'nombre', label: 'Nombre completo', placeholder: '¿Cómo te llamas?', Icon: IconUser, autoComplete: 'name', maxLength: 100 },
    { name: 'correo', label: 'Correo electrónico', placeholder: 'tu.correo@ejemplo.com', Icon: IconMail, autoComplete: 'email', type: 'email', maxLength: 100 },
    { name: 'password', label: 'Contraseña', placeholder: 'Crea una contraseña segura', Icon: IconLock, autoComplete: 'new-password', password: true, maxLength: 128 },
    { name: 'confirmacion', label: 'Confirmar contraseña', placeholder: 'Escribe de nuevo tu contraseña', Icon: IconLock, autoComplete: 'new-password', password: true, maxLength: 128 },
  ]

  return <div className="register-page">
    <LoginBotanical />
    <header className="register-header">
      <a className="register-brand" href="/" onClick={onNavigate} aria-label="Flor de higo, inicio"><BrandLogo decorative /><span className="brand-wordmark">Flor de higo<small>Florece desde tu interior</small></span></a>
      <a className="register-back" href="/" onClick={onNavigate}><IconArrowLeft size={17} aria-hidden="true" /> Volver al inicio</a>
    </header>

    <main id="main-content" tabIndex={-1} className="register-main">
      <section className="register-welcome" aria-labelledby="register-welcome-title">
        <span className="register-eyebrow"><IconLeaf size={18} aria-hidden="true" /> UN NUEVO COMIENZO</span>
        <h2 id="register-welcome-title">Tu bienestar<br />merece un<br /><em>espacio propio.</em></h2>
        <p>Da el primer paso hacia una relación más amable con tu cuerpo y tu mente. Aquí no hay juicios, solo acompañamiento.</p>
        <div className="register-promise"><span><IconHeartHandshake size={30} stroke={1.5} aria-hidden="true" /></span><div><strong>Acompañarte, no exigirte.</strong><p>Nutrición y psicología con una mirada humana.</p></div></div>
        <div className="register-principles"><span><IconCheck size={16} aria-hidden="true" /> Sin juicios</span><span><IconCheck size={16} aria-hidden="true" /> A tu ritmo</span><span><IconCheck size={16} aria-hidden="true" /> Con respeto</span></div>
      </section>

      <section className="register-card" aria-labelledby="register-title">
        <p className="register-card-eyebrow">TU BIENESTAR EMPIEZA CONTIGO</p>
        <h1 id="register-title" tabIndex={-1}>Crea tu cuenta</h1>
        <p className="register-description">Nos alegra que estés aquí. Empecemos por conocerte.</p>

        {preview && <div ref={resultRef} tabIndex={-1} className="register-feedback" role="status" aria-atomic="true"><IconCheck size={22} aria-hidden="true" /><div><strong>Tu cuenta está lista.</strong><p>Ya puedes iniciar sesión con tu correo y contraseña.</p></div></div>}

        <GoogleSignIn onSession={onGoogleSession} onBusyChange={setBusy} disabled={busy} />

        {failure && <p ref={resultRef} tabIndex={-1} className="register-error" role="alert" aria-atomic="true">{failure}</p>}
<p className="sr-only" role="status" aria-atomic="true">{busy ? 'Creando tu cuenta. Espera un momento.' : ''}</p>
        <form onSubmit={submit} noValidate className="register-form" aria-busy={busy}>
          {fields.map(({ name, label, placeholder, Icon, autoComplete, type, password, maxLength }) => <div className="register-field" key={name}>
            <label htmlFor={'register-' + name}>{label} <span aria-hidden="true">*</span></label>
            <div className={'register-input-wrap' + (errors[name] ? ' has-error' : '')}>
              <Icon size={19} stroke={1.6} aria-hidden="true" />
              <input id={'register-' + name} name={name} value={values[name]} onChange={change}
                type={password ? (visible ? 'text' : 'password') : (type || 'text')}
                autoComplete={autoComplete} placeholder={placeholder} maxLength={maxLength} required disabled={busy}
                minLength={name === 'password' ? 12 : undefined}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={[errors[name] && name + '-error', name === 'password' && 'password-hint'].filter(Boolean).join(' ') || undefined} />
              {name === 'password' && <button className="register-password-toggle" type="button" onClick={() => setVisible((previous) => !previous)} aria-label={visible ? 'Ocultar contraseñas' : 'Mostrar contraseñas'} aria-pressed={visible} aria-controls="register-password register-confirmacion">{visible ? <IconEyeOff size={20} aria-hidden="true" /> : <IconEye size={20} aria-hidden="true" />}</button>}
            </div>
            {errors[name] && <p id={name + '-error'} className="register-error">{errors[name]}</p>}
            {name === 'password' && <p id="password-hint" className="register-hint">Al menos 12 caracteres. Puedes usar una frase fácil de recordar.</p>}
          </div>)}

          <button className="register-submit" type="submit" disabled={busy || preview}>{busy ? 'Creando cuenta…' : preview ? 'Cuenta creada' : 'Crear cuenta'} <IconArrowRight size={19} aria-hidden="true" /></button>
          <p className="register-login">¿Ya tienes una cuenta? <a href="/iniciar-sesion" onClick={onNavigate}>Inicia sesión</a></p>
        </form>
        <div className="register-card-footer"><IconLeaf size={16} aria-hidden="true" /><span>Tu bienestar, a tu ritmo.</span></div>
      </section>
    </main>
    <LoginBotanical compact />
    <footer className="register-footer">Flor de higo · Florece desde tu interior</footer>
  </div>
}
