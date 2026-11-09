import { useEffect, useState } from 'react'
import { requestBlob } from '../services/api.js'

// Inline preview of a stored image: the bytes travel through the authenticated
// proxy (the JWT never lands in the URL). On failure it renders nothing, so the
// parent's plain "Abrir en Drive" link remains the fallback.
export default function ImagenArchivo({ token, src, alt, className = '' }) {
  const [url, setUrl] = useState('')
  const [estado, setEstado] = useState('cargando') // cargando | listo | fallo

  useEffect(() => {
    let vivo = true
    let creado = ''
    requestBlob(src, { token })
      .then(blob => {
        if (!vivo) return
        creado = URL.createObjectURL(blob)
        setUrl(creado)
        setEstado('listo')
      })
      .catch(() => { if (vivo) setEstado('fallo') })
    return () => {
      vivo = false
      if (creado) URL.revokeObjectURL(creado)
    }
  }, [token, src])

  if (estado === 'fallo') return null
  if (estado === 'cargando') {
    return <div role="status" aria-label="Cargando vista previa"
      className={`animate-pulse rounded-[10px] bg-[#F5EDF3] ${className}`} />
  }
  return <img src={url} alt={alt} loading="lazy" className={className} />
}
