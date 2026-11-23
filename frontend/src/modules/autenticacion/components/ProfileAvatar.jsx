import { uploadLimitMB, uploadLimitBytes } from '../../../services/uploadLimits.js'
import { useEffect, useId, useRef, useState } from 'react'
import { IconPhoto, IconTrash, IconUser } from '@tabler/icons-react'
import { fetchAvatarUrl, removeAvatar, uploadAvatar } from '../../../services/perfil.js'
import './account.css'

const TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_BYTES = uploadLimitBytes(6)

export default function ProfileAvatar({ token, nombre, hasAvatar, actions = false, onChanged }) {
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputId = useId()
  const urlRef = useRef(null)
  const initials = nombre.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

  function show(next) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = next
    setUrl(next)
  }

  useEffect(() => {
    let live = true
    setBusy(false)
    setError('')
    show(null)
    if (hasAvatar) {
      fetchAvatarUrl(token)?.then?.(fetched => { if (live && fetched) show(fetched) }).catch(() => {})
    }
    return () => { live = false }
  }, [hasAvatar, token])

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current) }, [])

  async function subir(archivo) {
    setError('')
    if (!TYPES.includes(archivo.type)) { setError('Elige una imagen PNG, JPG o WebP.'); return }
    if (archivo.size > MAX_BYTES) { setError(`La imagen no debe superar ${uploadLimitMB(6)} MB. Reduce su tamaño e intenta de nuevo.`); return }
    setBusy(true)
    try {
      const data = await uploadAvatar(token, archivo)
      show(data.tiene_avatar ? URL.createObjectURL(archivo) : null)
      onChanged?.(data.tiene_avatar)
    } catch (failure) {
      setError(failure?.message || 'No se pudo actualizar tu foto.')
    } finally {
      setBusy(false)
    }
  }

  async function quitar() {
    setBusy(true)
    setError('')
    try {
      await removeAvatar(token)
      show(null)
      onChanged?.(false)
    } catch (failure) {
      setError(failure?.message || 'No se pudo quitar tu foto.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="account-avatar">
    <span className="account-avatar-frame" aria-hidden="true">
      {url ? <img className="account-avatar-image" src={url} alt="" /> : initials ? initials : <IconUser size={30} stroke={1.5} />}
    </span>
    {busy && <p role="status" className="account-field-help">Trabajando con tu foto…</p>}
    {actions && <>
      <label className="account-primary" htmlFor={inputId}><IconPhoto size={17} aria-hidden="true" />Cambiar foto</label>
      <input id={inputId} className="account-visible-file" type="file" accept={TYPES.join(',')} aria-describedby={error ? inputId + '-error' : undefined}
        onChange={event => {
          const archivo = event.target.files?.[0]
          event.target.value = ''
          if (archivo) subir(archivo)
        }} />
      {url && <button type="button" className="account-secondary" disabled={busy} onClick={quitar}><IconTrash size={17} aria-hidden="true" />Quitar foto</button>}
      {error && <p id={inputId + '-error'} role="alert" className="account-error">{error}</p>}
    </>}
  </div>
}
