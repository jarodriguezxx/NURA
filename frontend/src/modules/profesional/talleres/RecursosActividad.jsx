import { uploadLimitMB } from '../../../services/uploadLimits.js'
import { useState } from 'react'
import { IconPlus, IconUpload, IconX } from '@tabler/icons-react'
import { createResource, createResourceLink, deleteResource, updateResource } from '../../../services/talleres.js'
import RecursosApoyo from '../../../components/RecursosApoyo.jsx'
import SelectorArchivo from '../../../components/SelectorArchivo.jsx'

const primary = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const okClass = 'rounded-[12px] border border-[#DCE7C4] bg-[#F3F7E8] px-4 py-3 text-[13px] text-[#4C5C1B]'

// Upload panel for one activity: picking a file publishes it right away (the green
// banner confirms it), plus any external video link that can be edited or removed.
// embebido: shown inside the ficha editor (no own padding, header or close button).
export default function RecursosActividad({ token, actividad, onCambio, onCerrar, embebido = false }) {
  const [archivo, setArchivo] = useState(null)
  const [enlace, setEnlace] = useState({ nombre: '', url: '' })
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  async function subir(file) {
    setSubiendo(true)
    setError('')
    setAviso('')
    try {
      await createResource(token, actividad.id_actividad, file)
      setArchivo(null)
      setAviso('Recurso publicado en la carpeta de esta actividad en Google Drive.')
      await onCambio()
    } catch (failure) {
      setError(failure.message) // the file stays chosen so the upload can be retried
    } finally {
      setSubiendo(false)
    }
  }

  function elegir(file) {
    setArchivo(file)
    if (file) subir(file) // auto-upload: no extra "Publicar" button to press
  }

  async function agregarEnlace(event) {
    event.preventDefault()
    setSubiendo(true)
    setError('')
    setAviso('')
    try {
      await createResourceLink(token, actividad.id_actividad, {
        nombre: enlace.nombre.trim(),
        url: enlace.url.trim(),
      })
      setEnlace({ nombre: '', url: '' })
      setAviso('Enlace agregado a la actividad.')
      await onCambio()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSubiendo(false)
    }
  }

  async function quitar(recurso) {
    const seguro = window.confirm(`¿Quitar "${recurso.nombre}" de esta actividad? El archivo se borra de Google Drive.`)
    if (!seguro) return
    setError('')
    setAviso('')
    try {
      await deleteResource(token, actividad.id_actividad, recurso.id_recurso)
      setAviso('Recurso quitado de la actividad.')
      await onCambio()
    } catch (failure) {
      setError(failure.message)
    }
  }

  // Rename any resource; links also get their URL fixed. Errors show inside the form.
  async function editar(recurso, datos) {
    await updateResource(token, actividad.id_actividad, recurso.id_recurso, datos)
    setAviso('Recurso actualizado.')
    await onCambio()
  }

  return (
    <div className={embebido
      ? 'grid gap-4 border-t border-[#ECE4E7] pt-4'
      : 'mt-4 grid gap-4 rounded-[16px] bg-[#FCFAF2] p-4'}>
      {!embebido && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#617223]">
              Recursos de apoyo
            </p>
            <p className="mt-1 text-[13px] text-[#766C72]">
              Material que verán las participantes junto a las instrucciones de «{actividad.titulo}».
            </p>
          </div>
          <button type="button" className={ghost} onClick={onCerrar}>
            <IconX size={16} aria-hidden /> Cerrar
          </button>
        </div>
      )}
      {embebido && (
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#617223]">
          Recursos de apoyo ({(actividad.recursos || []).length})
        </p>
      )}

      {error && <p role="alert" className={errorClass}>{error}</p>}
      {aviso && <p role="status" className={okClass}>{aviso}</p>}

      <div className="grid gap-3">
        <SelectorArchivo
          id={`recurso-archivo-${actividad.id_actividad}`}
          etiqueta={`Archivo de apoyo (imagen PNG/JPG o PDF, hasta ${uploadLimitMB()} MB)`}
          ayuda="Al elegirlo se sube solo, directo a la carpeta de esta actividad en Google Drive."
          archivo={archivo}
          onCambio={elegir}
          cargando={subiendo}
        />
        {error && archivo && !subiendo && (
          <div>
            <button type="button" className={ghost} onClick={() => subir(archivo)}>
              <IconUpload size={16} aria-hidden /> Reintentar subida
            </button>
          </div>
        )}
      </div>

      <form onSubmit={agregarEnlace} className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
        <div>
          <label className={label} htmlFor={`recurso-nombre-${actividad.id_actividad}`}>Nombre del video</label>
          <input id={`recurso-nombre-${actividad.id_actividad}`} required minLength={2} maxLength={255}
            value={enlace.nombre} onChange={event => setEnlace(previo => ({ ...previo, nombre: event.target.value }))}
            className={input} placeholder="Ej. Video: mi plato" />
        </div>
        <div>
          <label className={label} htmlFor={`recurso-url-${actividad.id_actividad}`}>
            Enlace (YouTube, Vimeo, TikTok o cualquier sitio)
          </label>
          <input id={`recurso-url-${actividad.id_actividad}`} type="url" required minLength={8} maxLength={2000}
            value={enlace.url} onChange={event => setEnlace(previo => ({ ...previo, url: event.target.value }))}
            className={input} placeholder="https://…" />
        </div>
        <button type="submit" className={primary} disabled={subiendo}>
          <IconPlus size={16} aria-hidden /> Agregar enlace
        </button>
      </form>

      <RecursosApoyo token={token} recursos={actividad.recursos || []}
        onQuitar={quitar} onEditar={editar} />
      {!(actividad.recursos || []).length && (
        <p className="text-[12px] text-[#766C72]">Sin recursos todavía: sube un PDF, una imagen o pega un video.</p>
      )}
    </div>
  )
}
