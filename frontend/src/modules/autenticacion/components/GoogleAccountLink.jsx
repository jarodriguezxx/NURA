import { useEffect, useId, useState } from 'react'
import { IconBrandGoogle, IconX } from '@tabler/icons-react'
import GoogleSignIn from './GoogleSignIn.jsx'
import { request } from '../../../services/api.js'
import '../google.css'

export default function GoogleAccountLink({ token, email }) {
  const [linked, setLinked] = useState(null)
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const inputId = useId()
  useEffect(() => {
    let active = true
    setError('')
    request('/auth/google/link', { token }).then(data => {
      if (active) setLinked(data.linked)
    }).catch(failure => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [token, attempt])

  function vincular() {
    setOpen(true)
    setConfirmed(false)
    setPassword('')
  }

  return <div className="google-account-link">
    {error && <div role="alert" className="google-account-alert"><span><IconX size={16} aria-hidden="true" />{error}</span><button type="button" onClick={() => setAttempt(value => value + 1)}>Volver a consultar</button></div>}
    <div className="google-row">
      <span className="google-row-logo" aria-hidden="true"><IconBrandGoogle size={21} /></span>
      <div>
        <strong>Google</strong>
        {linked === true
          && <small>Vinculada a tu cuenta Flor de higo. Ya puedes iniciar sesión con Google usando {email}.</small>}
        {linked === false
          && <small>Vincula tu cuenta de Google ({email}). Se conservan tu perfil y tu contraseña de Flor de higo.</small>}
        {linked === null && !error
          && <small>Consultando tu conexión…</small>}
      </div>
      {linked === true && <span className="google-status" data-estado="vinculado">Vinculado</span>}
      {linked === false && <button type="button" className="google-status google-status-action" onClick={vincular}>Conectar</button>}
    </div>
    {open && linked === false && <div className="google-account-form">
      <p role="status">Vincula la cuenta de Google que usa {email}. Se conservarán tu perfil y tu contraseña de Flor de higo.</p>
      <label htmlFor={inputId}>Confirma tu contraseña actual de Flor de higo</label>
      <input id={inputId} type="password" autoComplete="current-password" value={password} disabled={busy}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (password && !busy) setConfirmed(true) } }}
        onChange={event => { setPassword(event.target.value); setConfirmed(false) }} />
      {!confirmed && <button type="button" className="google-confirm" disabled={!password || busy} onClick={() => setConfirmed(true)}>Continuar para vincular Google</button>}
      {confirmed && <GoogleSignIn linkToken={token} password={password} disabled={busy} onBusyChange={setBusy}
        onSession={() => { setLinked(true); setOpen(false); setPassword(''); setConfirmed(false) }} />}
    </div>}
  </div>
}
