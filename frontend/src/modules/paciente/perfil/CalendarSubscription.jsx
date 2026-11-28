import { useEffect, useState } from 'react'
import GoogleCalendarConnection from './GoogleCalendarConnection.jsx'
import { IconMail } from '@tabler/icons-react'
import { activateCalendar, calendarStatus, deactivateCalendar } from '../../../services/calendario.js'

export default function CalendarSubscription({ token }) {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let alive = true
    calendarStatus(token).then(data => { if (alive) { setState(data); setError('') } })
      .catch(failure => { if (alive) setError(failure.message) })
    return () => { alive = false }
  }, [token, retry])
  async function change(enable) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setState(await (enable ? activateCalendar(token) : deactivateCalendar(token)))
      if (!enable) setNotice('Enlace desactivado. Elimina también la suscripción en tu calendario personal; las citas que ya copiaste pueden conservarse allí.')
    } catch (failure) {
      setError(failure.message + ' Consulta el estado antes de volver a intentar.')
    } finally { setBusy(false) }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(state.url)
      setNotice('Enlace copiado. Agrégalo como suscripción en tu calendario.')
    } catch {
      setNotice('Selecciona y copia el enlace del campo de abajo.')
    }
  }
  return <section className="profile-calendar" aria-labelledby="personal-calendar-title">
    <div className="profile-linked-account">
      <span className="profile-linked-logo" aria-hidden="true"><IconMail size={19} /></span>
      <div><strong id="personal-calendar-title">Correo y calendario</strong><small>Consulta tus citas confirmadas en tu calendario personal.</small></div>
      {state && <span className="profile-linked-status">{state.activo ? 'Enlace activo' : 'Sin activar'}</span>}
    </div>
    <div className="profile-calendar-body">
      <GoogleCalendarConnection token={token} />
      <h3>Otros calendarios y suscripción</h3>
      <p>Suscripción gratuita para Google Calendar, Apple Calendar u Outlook. Solo incluye fecha, hora y modalidad; consulta los detalles dentro de Flor de higo.</p>
      <p>La actualización depende de tu calendario y puede tardar. Para cambios recientes, revisa siempre tu agenda en Flor de higo. Los avisos por correo se gestionan por separado.</p>
      {error && <p role="alert" className="profile-calendar-error">{error}</p>}
      {!state && !error && <p role="status">Consultando conexión…</p>}
      {error && <button type="button" disabled={busy} className="profile-calendar-button" onClick={() => setRetry(value => value+1)}>Consultar estado</button>}
      {state && !state.activo && <button type="button" disabled={busy} className="profile-calendar-button" onClick={() => change(true)}>{busy ? 'Activando…' : 'Activar calendario personal'}</button>}
      {state?.activo && <>
        <label htmlFor="personal-calendar-url">Tu enlace privado</label>
        <input id="personal-calendar-url" type="text" readOnly value={state.url || ''} spellCheck={false} autoComplete="off"
          onFocus={event => event.target.select()} />
        <small>Quien tenga este enlace podrá consultar las fechas de tus citas. Compártelo solo con tu servicio de calendario.</small>
        <div className="profile-calendar-actions">
          {state.url?.startsWith('https://') && <a className="profile-calendar-button" href={state.url.replace(/^https:/, 'webcal:')}>Suscribirme en Apple Calendar</a>}
          <button type="button" className="profile-calendar-button" disabled={busy} onClick={copy}>Copiar enlace</button>
          <button type="button" className="profile-calendar-button" disabled={busy} onClick={() => change(false)}>{busy ? 'Desactivando…' : 'Desactivar enlace'}</button>
        </div>
        <details>
          <summary>Cómo añadirlo a mi calendario</summary>
          <p><strong>Google Calendar:</strong> desde un navegador de computadora, entra a Otros calendarios → + → Desde URL. Pega el enlace y pulsa Añadir calendario. Después aparecerá también en tu teléfono con esa misma cuenta.</p>
          <p><strong>Apple Calendar:</strong> elige añadir un calendario de suscripción y pega el enlace. <strong>Outlook:</strong> Añadir calendario → Suscribirse desde la web.</p>
          <p>Usa la opción de suscripción; importar un archivo solo crea una copia y no actualiza los cambios.</p>
        </details>
      </>}
      {notice && <p role="status">{notice}</p>}
    </div>
  </section>
}
