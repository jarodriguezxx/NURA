import { useEffect, useId, useState } from 'react'
import GoogleSignIn from './GoogleSignIn.jsx'
import { request } from '../../../services/api.js'

export default function GoogleAccountLink({ token, email }) {
  const [linked, setLinked] = useState(null)
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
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
  return <div className="google-account-link">
    <h3 className="font-serif text-xl font-semibold">Google</h3>
    {error && <div role="alert"><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Volver a consultar</button></div>}
    {linked === null && !error && <p role="status">Consultando tu conexión…</p>}
    {linked === true && <p role="status">Google está vinculado. Ya puedes iniciar sesión con Google usando tu cuenta NURA.</p>}
    {linked === false && <>
      <p>Vincula la cuenta de Google que usa {email}. Se conservarán tu perfil y tu contraseña de NURA.</p>
      <label htmlFor={inputId}>Confirma tu contraseña actual de NURA</label>
      <input id={inputId} type="password" autoComplete="current-password" value={password} disabled={busy}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (password && !busy) setConfirmed(true) } }}
        onChange={event => { setPassword(event.target.value); setConfirmed(false) }} />
      {!confirmed && <button type="button" className="profile-primary" disabled={!password || busy} onClick={() => setConfirmed(true)}>Continuar para vincular Google</button>}
      {confirmed && <GoogleSignIn linkToken={token} password={password} disabled={busy} onBusyChange={setBusy}
        onSession={() => { setLinked(true); setPassword(''); setConfirmed(false) }} />}
    </>}
  </div>
}
