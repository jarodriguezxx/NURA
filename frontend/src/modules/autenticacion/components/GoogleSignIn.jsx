import { useEffect, useRef, useState } from 'react'
import { IconBrandGoogle } from '@tabler/icons-react'
import { request } from '../../../services/api.js'
import '../google.css'
import { createGoogleCoordinator } from '../googleCoordinator.js'

let sdkPromise
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client?hl=es'
    script.async = true
    const timer = setTimeout(() => fail(), 15000)
    function fail() {
      clearTimeout(timer)
      script.remove()
      sdkPromise = undefined
      reject(new Error('No se pudo cargar Google. Revisa tu conexión e intenta de nuevo.'))
    }
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      if (window.google?.accounts?.id) resolve(window.google.accounts.id)
      else fail()
    }
    document.head.appendChild(script)
  })
  return sdkPromise
}

// Preserve the coordinator during Vite hot updates as well as React remounts.
const hotData = import.meta.hot?.data
const coordinator = hotData?.googleCoordinator ?? createGoogleCoordinator(async () => {
  const config = await request('/auth/google/config')
  if (!config.enabled) return { config }
  const google = await loadGoogle()
  const challenge = await request('/auth/google/challenge', { method: 'POST', credentials: 'include' })
  return { config, google, challenge }
})
if (hotData) hotData.googleCoordinator = coordinator

export default function GoogleSignIn({ onSession, onBusyChange, disabled = false, linkToken, deleteToken, password }) {
  const container = useRef(null)
  const callbacks = useRef({ onSession, onBusyChange, disabled, deleteToken, linkToken, password })
  const pending = useRef(false)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  callbacks.current = { onSession, onBusyChange, disabled, deleteToken, linkToken, password }

  useEffect(() => {
    let active = true
    let timer
    let detach
    setStatus('loading')
    setError('')
    async function prepare() {
      try {
        const binding = await coordinator.attach(container.current, async ({ credential }) => {
            if (!active || pending.current || callbacks.current.disabled) return
            if (!credential) { setError('No se completó el acceso con Google. Intenta de nuevo.'); return }
            pending.current = true
            callbacks.current.onBusyChange?.(true)
            setStatus('busy')
            setError('')
            try {
              const deleting = Boolean(callbacks.current.deleteToken)
              const linking = Boolean(callbacks.current.linkToken)
              const endpoint = deleting ? '/perfil/eliminar' : linking ? '/auth/google/link' : '/auth/google'
              const session = await request(endpoint, {
                method: 'POST', credentials: 'include', token: callbacks.current.deleteToken || callbacks.current.linkToken,
                body: JSON.stringify(deleting ? { credential } : linking ? { credential, password: callbacks.current.password } : { credential }),
              })
              coordinator.consume()
              if (active) await callbacks.current.onSession(session)
            } catch (failure) {
              if (active) { setError(failure.message); setStatus(coordinator.needsRefresh() ? 'refresh' : 'error') }
            } finally {
              pending.current = false
              callbacks.current.onBusyChange?.(false)
            }
        }, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'es', width: Math.min(360, Math.max(200, container.current.parentElement.clientWidth - 4)) })
        if (!active) { binding.detach?.(); return }
        detach = binding.detach
        if (binding.unavailable) { setStatus('unavailable'); return }
        if (binding.refresh) { setStatus('refresh'); return }
        setStatus('ready')
        timer = setTimeout(() => {
          if (active && !pending.current) setStatus('refresh')
        }, Math.max(0, binding.expiresAt - Date.now()))
      } catch (failure) {
        if (active) { setError(failure.message); setStatus(coordinator.needsRefresh() ? 'refresh' : 'error') }
      }
    }
    prepare()
    return () => { active = false; clearTimeout(timer); detach?.() }
  }, [attempt])

  return <div className="google-access" aria-busy={status === 'busy'}>
    <div className="google-separator"><span>O continúa con</span></div>
    <div className="google-official-button" ref={container} inert={disabled || status !== 'ready'} hidden={status !== 'ready'} />
    {status !== 'ready' && <button type="button" className="google-placeholder" disabled>
      <IconBrandGoogle size={20} aria-hidden="true" />
      {status === 'loading' ? 'Preparando Google…' : status === 'busy' ? 'Verificando con Google…' : 'Continuar con Google'}
    </button>}
    {status === 'unavailable' && <p className="google-help">El acceso con Google aún no está disponible. Puedes usar tu correo y contraseña.</p>}
    {status === 'refresh' && <p role="status" className="google-help">Este intento de Google terminó o venció. Actualiza la página para iniciar uno nuevo.</p>}
    {status === 'refresh' && <button type="button" onClick={() => window.location.reload()}>Actualizar para usar Google</button>}
    {error && <div role="alert" className="google-error"><p>{error}</p><button type="button" onClick={() => coordinator.needsRefresh() ? window.location.reload() : setAttempt(value => value + 1)} disabled={disabled}>Volver a intentar Google</button></div>}
  </div>
}
