import { useState } from 'react'
import {
  IconCheck,
  IconEdit,
  IconExternalLink,
  IconFileText,
  IconLink,
  IconPhoto,
  IconTrash,
  IconVideo,
  IconX,
} from '@tabler/icons-react'
import ImagenArchivo from './ImagenArchivo.jsx'
import { resourceFilePath } from '../services/talleres.js'

const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const quitarLink = 'inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8B2C41] hover:underline'
const editarLink = 'inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#581E4B] hover:underline'
const primaryChico = 'inline-flex items-center gap-1.5 rounded-[10px] bg-[#581E4B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#71305F]'
const ghostChico = 'inline-flex items-center gap-1.5 rounded-[10px] border border-[#D6CDD3] px-3 py-1.5 text-[12px] font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const inputChico = 'w-full rounded-[10px] border border-[#D6CDD3] bg-white px-3 py-2 text-[13px] text-[#40373C] outline-none focus:border-[#7A426E]'
const labelChico = 'text-[12px] font-semibold text-[#40373C]'
const itemClass = 'rounded-[12px] border border-[#ECE4E7] bg-[#FFFEFD]'

function idSeguro(valor) {
  return /^[\w-]{5,20}$/.test(valor) ? valor : null
}

// YouTube/Shorts/youtu.be/Vimeo play inline; every other site stays a plain link.
function embebible(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
  if (host === 'youtu.be') {
    const id = idSeguro(parsed.pathname.split('/').filter(Boolean)[0] || '')
    return id ? `https://www.youtube.com/embed/${id}` : null
  }
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    if (parsed.pathname === '/watch') {
      const id = idSeguro(parsed.searchParams.get('v') || '')
      return id ? `https://www.youtube.com/embed/${id}` : null
    }
    const partes = parsed.pathname.split('/').filter(Boolean)
    if (partes[0] === 'embed' && idSeguro(partes[1] || '')) return `https://www.youtube.com/embed/${partes[1]}`
    if ((partes[0] === 'shorts' || partes[0] === 'live') && idSeguro(partes[1] || '')) {
      return `https://www.youtube.com/embed/${partes[1]}`
    }
    return null
  }
  if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    const ultima = parsed.pathname.split('/').filter(Boolean).pop() || ''
    return /^\d+$/.test(ultima) ? `https://player.vimeo.com/video/${ultima}` : null
  }
  return null
}

function IconoRecurso({ tipo, nombre }) {
  if (tipo === 'Enlace') return <IconLink size={15} aria-hidden className="shrink-0 text-[#617223]" />
  const bajo = (nombre || '').toLowerCase()
  if (bajo.endsWith('.pdf')) return <IconFileText size={15} aria-hidden className="shrink-0 text-[#617223]" />
  if (bajo.endsWith('.png') || bajo.endsWith('.jpg') || bajo.endsWith('.jpeg')) {
    return <IconPhoto size={15} aria-hidden className="shrink-0 text-[#617223]" />
  }
  return <IconVideo size={15} aria-hidden className="shrink-0 text-[#617223]" />
}

function esImagen(nombre) {
  return /\.(png|jpe?g)$/i.test(nombre || '')
}

// Support resources of one activity, shared by the specialist and the patient views.
// Images preview inline through the authenticated proxy, videos embed as iframes.
// onQuitar/onEditar (specialist only) add delete and rename actions to every resource.
// sinTitulo hides the "Recursos de apoyo" label when the ficha itself is a Recurso.
export default function RecursosApoyo({ token, recursos, onQuitar, onEditar, sinTitulo = false }) {
  const [editando, setEditando] = useState(null) // id_recurso en edición
  const [borrador, setBorrador] = useState({ nombre: '', url: '' })
  const [error, setError] = useState('')

  if (!recursos || recursos.length === 0) return null

  function empezar(recurso) {
    setError('')
    setEditando(recurso.id_recurso)
    setBorrador({ nombre: recurso.nombre || '', url: recurso.url || '' })
  }

  async function guardar(event, recurso) {
    event.preventDefault()
    setError('')
    const datos = { nombre: borrador.nombre.trim() }
    if (recurso.tipo === 'Enlace') datos.url = borrador.url.trim()
    try {
      await onEditar(recurso, datos) // the parent refreshes; errors bubble up here
      setEditando(null)
    } catch (failure) {
      setError(failure.message)
    }
  }

  return (
    <div className="mt-4">
      {!sinTitulo && (
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#617223]">Recursos de apoyo</p>
      )}
      <ul className="mt-2 space-y-3">
        {recursos.map(recurso => {
          const embeber = recurso.tipo === 'Enlace' ? embebible(recurso.url) : null
          const imagen = recurso.tipo === 'Archivo' && esImagen(recurso.nombre)
          return (
            <li key={recurso.id_recurso} className={itemClass}>
              {embeber ? (
                <div>
                  <p className="flex items-center gap-2 px-3 pt-2.5 text-[13px] font-semibold text-[#40373C]">
                    <IconoRecurso tipo={recurso.tipo} nombre={recurso.nombre} />
                    <span className="truncate">{recurso.nombre}</span>
                  </p>
                  {/* Embeds stay bounded (max width + 16:9) so a link never takes over the page. */}
                  <div className="mx-auto mt-2 w-full max-w-[520px] px-3 pb-3">
                    <div className="aspect-video">
                      <iframe src={embeber} title={recurso.nombre} loading="lazy" allowFullScreen
                        className="h-full w-full rounded-[10px] border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" />
                    </div>
                  </div>
                </div>
              ) : imagen ? (
                <div className="p-3">
                  <p className="flex items-center gap-2 text-[13px] font-semibold text-[#40373C]">
                    <IconoRecurso tipo={recurso.tipo} nombre={recurso.nombre} />
                    <span className="truncate">{recurso.nombre}</span>
                  </p>
                  {token && (
                    <ImagenArchivo token={token}
                      src={resourceFilePath(recurso.id_actividad, recurso.id_recurso)}
                      alt={`Vista previa de ${recurso.nombre}`}
                      className="mt-2 max-h-72 w-full rounded-[10px] object-contain bg-[#FCFAF2]" />
                  )}
                  <a href={recurso.url} target="_blank" rel="noreferrer noopener"
                    className={actionLink + ' mt-2 inline-flex'}>
                    <IconExternalLink size={14} aria-hidden /> Abrir en Drive
                  </a>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2 text-[13px] text-[#40373C]">
                    <IconoRecurso tipo={recurso.tipo} nombre={recurso.nombre} />
                    <span className="truncate">{recurso.nombre}</span>
                  </span>
                  <a href={recurso.url} target="_blank" rel="noreferrer noopener" className={actionLink}>
                    <IconExternalLink size={14} aria-hidden /> Abrir
                  </a>
                </div>
              )}
              {(onQuitar || onEditar) && (
                editando === recurso.id_recurso ? (
                  <form onSubmit={event => guardar(event, recurso)}
                    className="grid gap-2 border-t border-[#ECE4E7] px-3 py-2.5">
                    <div>
                      <label className={labelChico + ' mb-1 block'} htmlFor={`recurso-nombre-${recurso.id_recurso}`}>
                        Nombre
                      </label>
                      <input id={`recurso-nombre-${recurso.id_recurso}`} required minLength={2} maxLength={255}
                        value={borrador.nombre}
                        onChange={event => setBorrador(previo => ({ ...previo, nombre: event.target.value }))}
                        className={inputChico} />
                    </div>
                    {recurso.tipo === 'Enlace' && (
                      <div>
                        <label className={labelChico + ' mb-1 block'} htmlFor={`recurso-url-${recurso.id_recurso}`}>
                          Enlace
                        </label>
                        <input id={`recurso-url-${recurso.id_recurso}`} type="url" required minLength={8}
                          maxLength={2000} value={borrador.url}
                          onChange={event => setBorrador(previo => ({ ...previo, url: event.target.value }))}
                          className={inputChico} placeholder="https://…" />
                      </div>
                    )}
                    {error && <p role="alert" className="text-[12px] text-[#8B2C41]">{error}</p>}
                    <div className="flex gap-2">
                      <button type="submit" className={primaryChico}>
                        <IconCheck size={13} aria-hidden /> Guardar
                      </button>
                      <button type="button" className={ghostChico}
                        onClick={() => { setEditando(null); setError('') }}>
                        <IconX size={13} aria-hidden /> Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex justify-end gap-4 border-t border-[#ECE4E7] px-3 py-2">
                    {onEditar && (
                      <button type="button" className={editarLink} onClick={() => empezar(recurso)}>
                        <IconEdit size={14} aria-hidden /> Editar
                      </button>
                    )}
                    {onQuitar && (
                      <button type="button" className={quitarLink} onClick={() => onQuitar(recurso)}>
                        <IconTrash size={14} aria-hidden /> Quitar recurso
                      </button>
                    )}
                  </div>
                )
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
