import { useEffect, useRef, useState } from 'react'
import { IconBrandGoogle } from '@tabler/icons-react'
import { request } from '../../../services/api.js'
import '../google.css'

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

export default function GoogleSignIn({ onSession, onBusyChange, disabled = false, linkToken, password }) {
  const container = useRef(null)
  const callbacks = useRef({ onSession, onBusyChange, disabled, linkToken, password })
  const pending = useRef(false)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  callbacks.current = { onSession, onBusyChange, disabled, linkToken, password }

  useEffect(() => {
    let active = true
    let timer
    setStatus('loading')
    setError('')
    async function prepare() {
      try {
        const config = await request('/auth/google/config')
        if (!active) return
        if (!config.enabled) { setStatus('unavailable'); return }
        const google = await loadGoogle()
        if (!active) return
        const challenge = await request('/auth/google/challenge', { method: 'POST', credentials: 'include' })
        if (!active) return
        google.initialize({
          client_id: config.client_id,
          nonce: challenge.nonce,
          ux_mode: 'popup',
          auto_select: false,
          callback: async ({ credential }) => {
            if (!active || pending.current || callbacks.current.disabled) return
            if (!credential) { setError('No se completó el acceso con Google. Intenta de nuevo.'); return }
            pending.current = true
            callbacks.current.onBusyChange?.(true)
            setStatus('busy')
            setError('')
            try {
              const linking = Boolean(callbacks.current.linkToken)
              const session = await request(linking ? '/auth/google/link' : '/auth/google', {
                method: 'POST', credentials: 'include', token: callbacks.current.linkToken,
                body: JSON.stringify(linking ? { credential, password: callbacks.current.password } : { credential }),
              })
              if (active) await callbacks.current.onSession(session)
            } catch (failure) {
              if (active) { setError(failure.message); setStatus('error') }
            } finally {
              pending.current = false
              callbacks.current.onBusyChange?.(false)
            }
          },
        })
        container.current.replaceChildren()
        google.renderButton(container.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'es', width: Math.min(360, Math.max(200, container.current.parentElement.clientWidth - 4)) })
        setStatus('ready')
        timer = setTimeout(() => { if (active && !pending.current) setAttempt(value => value + 1) }, challenge.expires_in * 1000 - 15000)
      } catch (failure) {
        if (active) { setError(failure.message); setStatus('error') }
      }
    }
    prepare()
    return () => { active = false; clearTimeout(timer) }
  }, [attempt])

  return <div className="google-access" aria-busy={status === 'busy'}>
    <div className="google-separator"><span>O continúa con</span></div>
    <div className="google-official-button" ref={container} inert={disabled || status !== 'ready'} hidden={status !== 'ready'} />
    {status !== 'ready' && <button type="button" className="google-placeholder" disabled>
      <IconBrandGoogle size={20} aria-hidden="true" />
      {status === 'loading' ? 'Preparando Google…' : status === 'busy' ? 'Verificando con Google…' : 'Continuar con Google'}
    </button>}
    {status === 'unavailable' && <p className="google-help">El acceso con Google aún no está disponible. Puedes usar tu correo y contraseña.</p>}
    {error && <div role="alert" className="google-error"><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)} disabled={disabled}>Volver a intentar Google</button></div>}
  </div>
}
