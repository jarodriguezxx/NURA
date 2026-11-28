import { useEffect, useRef, useState } from 'react'
import { connectGoogleCalendar, disconnectGoogleCalendar, googleCalendarStatus, syncGoogleCalendar } from '../../../services/calendario.js'

export default function GoogleCalendarConnection({ token }) {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState('')
  const [pending, setPending] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)
  const popup = useRef(null)
  useEffect(() => {
    let alive = true
    googleCalendarStatus(token).then(value => { if (alive) { setState(value); setError('') } })
      .catch(failure => { if (alive) setError(failure.message) })
    return () => { alive = false }
  }, [token, retry])
  useEffect(() => {
    if (!pending) return
    let alive = true, checking = false
    const start = Date.now()
    const interval = setInterval(async () => {
      if (!alive || checking) return
      if (Date.now() - start > 600000) {
        setPending(false)
        setNotice('La autorización caducó. Consulta el estado antes de volver a conectar.')
        return
      }
      checking = true
      try {
        const value = await googleCalendarStatus(token)
        if (!alive) return
        setState(value)
        if (value.conectado) {
          clearInterval(interval)
          setBusy('sync')
          popup.current?.close()
          try {
            const outcome = await syncGoogleCalendar(token)
            if (alive) setNotice(outcome.pendientes ? 'Cuenta conectada. Las citas restantes se agregarán en las siguientes revisiones.' : 'Cuenta conectada y citas sincronizadas.')
          } catch (failure) { if (alive) setError(failure.message) }
          finally { if (alive) { setBusy(''); setPending(false); setRetry(value => value + 1) } }
        } else if (value.estado === 'reautorizar' || value.error === 'cancelado') {
          setPending(false)
          setError('No se completó la autorización. Puedes consultar el estado y volver a conectar.')
        } else if (value.estado === 'revision') {
          setPending(false)
          setError('Google no confirmó la creación del calendario. Revisa tu cuenta antes de desconectar y volver a intentar.')
        }
      } catch (failure) { if (alive) setError(failure.message) }
      finally { checking = false }
    }, 5000)
    return () => { alive = false; clearInterval(interval) }
  }, [pending, token])

  async function connect() {
    if (busy || pending) return
    // Open synchronously from the user's click; authorization codes never enter this page.
    const windowRef = window.open('about:blank', 'nura-personal-calendar', 'popup,width=540,height=720')
    if (!windowRef) { setError('Permite abrir ventanas emergentes para conectar tu calendario.'); return }
    popup.current = windowRef
    setBusy('connect'); setError(''); setNotice('')
    try {
      const result = await connectGoogleCalendar(token)
      const destination = new URL(result.url)
      if (destination.origin !== 'https://accounts.google.com') throw new Error('No se pudo abrir la autorización de Google.')
      windowRef.location.replace(destination.href)
      setPending(true)
    } catch (failure) { windowRef.close(); setError(failure.message) }
    finally { setBusy('') }
  }
  async function sync() {
    setBusy('sync'); setError(''); setNotice('')
    try {
      const outcome = await syncGoogleCalendar(token)
      setNotice(outcome.pendientes ? 'Hay cambios pendientes. Se procesarán en las siguientes revisiones automáticas.' : 'Tus citas están actualizadas en Google Calendar.')
      setState(await googleCalendarStatus(token))
    } catch (failure) { setError(failure.message); setRetry(value => value + 1) }
    finally { setBusy('') }
  }
  async function disconnect() {
    setBusy('disconnect'); setError(''); setNotice('')
    try {
      setState(await disconnectGoogleCalendar(token))
      setConfirm(false)
      setNotice('Conexión desactivada. Para quitar las citas ya agregadas, elimina el calendario «NURA - Mis citas» en Google Calendar. También puedes retirar el permiso de la aplicación en tu cuenta de Google.')
    } catch (failure) { setError(failure.message) }
    finally { setBusy('') }
  }
  const connected = state?.conectado
  return <div className="profile-google-calendar">
    <h3>Google Calendar</h3>
    <p>Conecta tu cuenta para agregar tus citas confirmadas a un calendario separado llamado «NURA - Mis citas». Incluye fecha, hora y modalidad; los detalles se consultan en Flor de higo.</p>
    <p>Los cambios y cancelaciones se revisan aproximadamente cada 30 minutos. También puedes sincronizar al momento. Los avisos por correo se gestionan por separado.</p>
    {!state && !error && <p role="status">Consultando conexión con Google…</p>}
    {state && !state.configurado && <p>La conexión directa con Google todavía no está habilitada. Puedes usar la suscripción de abajo.</p>}
    {connected && <p><strong>Google Calendar conectado</strong></p>}
    {state?.estado === 'reautorizar' && <p>Google solicita que autorices de nuevo el calendario. Si conectas otra vez, se creará un calendario nuevo; puedes eliminar el anterior en Google.</p>}
    {state?.estado === 'revision' && <p>Revisa si se creó el calendario en Google antes de desconectar y volver a intentar.</p>}
    {error && <p role="alert" className="profile-calendar-error">{error}</p>}
    <div className="profile-calendar-actions">
      {state?.configurado && !connected && state.estado !== 'revision' && <button type="button" className="profile-calendar-button" disabled={Boolean(busy) || pending} onClick={connect}>{pending ? 'Esperando autorización…' : busy === 'connect' ? 'Abriendo Google…' : 'Conectar con Google Calendar'}</button>}
      {pending && <button type="button" className="profile-calendar-button" disabled={Boolean(busy)} onClick={() => { popup.current?.close(); setPending(false); setRetry(value => value + 1) }}>Dejar de esperar</button>}
      {connected && <button type="button" className="profile-calendar-button" disabled={Boolean(busy)} onClick={sync}>{busy === 'sync' ? 'Sincronizando…' : 'Sincronizar ahora'}</button>}
      {state?.configurado && ['conectado', 'reautorizar', 'revision'].includes(state.estado) && <button type="button" className="profile-calendar-button" disabled={Boolean(busy)} onClick={() => setConfirm(true)}>Desconectar Google Calendar</button>}
      {error && <button type="button" className="profile-calendar-button" disabled={Boolean(busy)} onClick={() => setRetry(value => value + 1)}>Consultar conexión</button>}
    </div>
    {confirm && <div className="profile-calendar-confirm" role="group" aria-label="Confirmar desconexión">
      <p>Se detendrá la sincronización. El calendario y las citas ya agregadas permanecerán en Google hasta que los elimines allí.</p>
      <div className="profile-calendar-actions"><button type="button" className="profile-calendar-button" disabled={Boolean(busy)} onClick={disconnect}>Confirmar desconexión</button><button type="button" className="profile-calendar-button" disabled={Boolean(busy)} onClick={() => setConfirm(false)}>Cancelar</button></div>
    </div>}
    {notice && <p role="status">{notice}</p>}
  </div>
}
