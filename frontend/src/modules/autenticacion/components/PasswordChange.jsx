import { useEffect, useState } from 'react'
import { IconLock } from '@tabler/icons-react'
import { changePassword } from '../../../services/perfil.js'

export default function PasswordChange({ token, debeCambiar = false, sinContrasena = false }) {
  const [open, setOpen] = useState(false)
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const invalid = nueva.length < 12 || nueva !== repetida
  const modoSetup = Boolean(sinContrasena)

  useEffect(() => {
    if (debeCambiar) setOpen(true)
  }, [debeCambiar])

  async function enviar(event) {
    event.preventDefault()
    setError('')
    if (nueva.length < 12) { setError('Tu nueva contraseña necesita al menos 12 caracteres.'); return }
    if (nueva !== repetida) { setError('Las contraseñas nuevas no coinciden.'); return }
    setBusy(true)
    try {
      if (modoSetup) {
        await changePassword(token, { contrasena: nueva })
        setStatus('Tu contraseña se estableció. La usarás la próxima vez que entres con tu correo.')
      } else {
        await changePassword(token, { contrasena_actual: actual, contrasena: nueva })
        setStatus('Tu contraseña se actualizó. Úsala la próxima vez que entres con tu correo.')
      }
      setActual(''); setNueva(''); setRepetida('')
      setOpen(false)
    } catch (failure) {
      setError(failure?.message || 'No se pudo actualizar tu contraseña.')
    } finally {
      setBusy(false)
    }
  }

  const texto = modoSetup
    ? 'Establece tu contraseña local para proteger tu cuenta. También protege el acceso con Google.'
    : 'Cambia la contraseña con la que entras con tu correo. Tu rol y tu cuenta se mantienen sin cambios.'

  return (
    <div>
      <p className="account-note"><IconLock size={15} aria-hidden="true" /><span>{texto}</span></p>
      {status && <p role="status" className="account-status">{status}</p>}
      {open
        ? <form onSubmit={enviar} noValidate>
            {modoSetup
              ? <p className="account-field-help">Crea una contraseña personal de al menos 12 caracteres.</p>
              : <>
                <label className="account-label" htmlFor="account-password-current">Contraseña actual</label>
                <input id="account-password-current" className="account-input" type="password" autoComplete="current-password" value={actual} disabled={busy} onChange={event => { setActual(event.target.value); setError('') }} />
              </>}
            <label className="account-label" htmlFor="account-password-new">Nueva contraseña</label>
            <input id="account-password-new" className="account-input" type="password" autoComplete="new-password" minLength={12}
              value={nueva} disabled={busy} onChange={event => { setNueva(event.target.value); setError('') }} />
            <p className="account-field-help">Mínimo 12 caracteres. Usa una que no uses en otros sitios.</p>
            <label className="account-label" htmlFor="account-password-repeat">Repite la nueva contraseña</label>
            <input id="account-password-repeat" className="account-input" type="password" autoComplete="new-password"
              value={repetida} disabled={busy} onChange={event => { setRepetida(event.target.value); setError('') }} />
            {error && <p role="alert" className="account-error">{error}</p>}
            <div className="account-danger-actions">
              <button type="button" className="account-secondary" disabled={busy} onClick={() => { setOpen(false); setError(''); setStatus('') }}>Cancelar</button>
              <button type="submit" className="account-primary" disabled={busy || !nueva || invalid}>{modoSetup ? 'Establecer contraseña' : 'Guardar contraseña'}</button>
            </div>
          </form>
        : <div className="account-danger-actions">
            <button type="button" className="account-secondary" onClick={() => { setOpen(true); setStatus('') }}>{modoSetup ? 'Establecer contraseña' : 'Cambiar mi contraseña'}</button>
          </div>}
    </div>
  )
}
