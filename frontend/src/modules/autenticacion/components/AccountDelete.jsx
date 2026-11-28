import { useState } from 'react'
import { deleteAccountWithPassword } from '../../../services/perfil.js'
import GoogleSignIn from './GoogleSignIn.jsx'

const pasos = { reposo: 'reposo', confirmar: 'confirmar', contrasena: 'contrasena', google: 'google' }

export default function AccountDelete({ token, account, onDeleted }) {
  const [paso, setPaso] = useState(pasos.reposo)
  const [entendido, setEntendido] = useState(false)
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sinContrasena = Boolean(account.creada_con_google)

  async function eliminar() {
    setBusy(true)
    setError('')
    try {
      await deleteAccountWithPassword(token, contrasena)
      onDeleted?.()
    } catch (failure) {
      setError(failure?.message || 'No se pudo eliminar tu cuenta.')
      setBusy(false)
    }
  }

  if (paso === pasos.confirmar) {
    return <div>
      <p className="account-danger-intro">Esta decisión es final. Para continuar marca la casilla y pulsa continuar.</p>
      <label className="account-danger-check">
        <input type="checkbox" checked={entendido} onChange={event => setEntendido(event.target.checked)} />
        <span>Entiendo que <strong>no se puede deshacer</strong> y que quiero eliminar mi cuenta.</span>
      </label>
      {error && <p role="alert" className="account-error">{error}</p>}
      <div className="account-danger-actions">
        <button type="button" className="account-secondary" onClick={() => { setPaso(pasos.reposo); setEntendido(false); setError('') }}>Volver</button>
        <button type="button" className="account-primary" disabled={!entendido}
          onClick={() => setPaso(sinContrasena ? pasos.google : pasos.contrasena)}>Continuar</button>
      </div>
    </div>
  }

  if (paso === pasos.contrasena) {
    return <div>
      <p className="account-danger-intro">Confirma tu contraseña actual de Flor de higo para eliminar {account.correo}.</p>
      <label className="account-label" htmlFor="account-delete-password">Tu contraseña actual</label>
      <input id="account-delete-password" className="account-input" type="password" autoComplete="current-password"
        value={contrasena} disabled={busy}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (contrasena && !busy) eliminar() } }}
        onChange={event => { setContrasena(event.target.value); setError('') }} />
      {error && <p role="alert" className="account-error">{error}</p>}
      <div className="account-danger-actions">
        <button type="button" className="account-secondary" disabled={busy} onClick={() => { setPaso(pasos.confirmar); setError('') }}>Volver</button>
        <button type="button" className="account-primary" disabled={busy || !contrasena} onClick={eliminar}>Eliminar mi cuenta</button>
      </div>
    </div>
  }

  if (paso === pasos.google) {
    return <div>
      <p className="account-danger-intro">Tu cuenta se maneja con Google. Confirma con la misma cuenta de Google ({account.correo}) para eliminarla.</p>
      {error && <p role="alert" className="account-error">{error}</p>}
      <GoogleSignIn deleteToken={token} disabled={busy} onBusyChange={setBusy} onSession={() => onDeleted?.()} />
      <div className="account-danger-actions">
        <button type="button" className="account-secondary" disabled={busy} onClick={() => { setPaso(pasos.confirmar); setError('') }}>Volver</button>
      </div>
      <p className="account-google-note">Nunca compartimos datos: Google solo firma tu confirmación en una ventana temporal.</p>
    </div>
  }

  return <div>
    <p className="account-danger-intro">Eliminar tu cuenta de Flor de higo es permanente.</p>
    <ul className="account-danger-list">
      <li>Se borra tu perfil: nombre, ocupación, descripción y foto.</li>
      <li>Se elimina el acceso con Google vinculado a esta cuenta.</li>
      <li>La eliminación <strong>no se puede deshacer</strong>: si vuelves un día, sería con una cuenta completamente nueva.</li>
    </ul>
    <div className="account-danger-actions">
      <button type="button" className="account-secondary" onClick={() => setPaso(pasos.confirmar)}>Eliminar mi cuenta…</button>
    </div>
  </div>
}
