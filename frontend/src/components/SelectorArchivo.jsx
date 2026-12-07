import { uploadLimitMB, uploadLimitBytes } from '../services/uploadLimits.js'
import { useRef, useState } from 'react'
import { IconFileText, IconPhoto, IconUpload, IconX } from '@tabler/icons-react'

const MAX_BYTES = uploadLimitBytes()
const EXTENSIONES = ['png', 'jpg', 'jpeg', 'pdf']
const ACEPTA = 'image/png,image/jpeg,application/pdf,.pdf'

const zonaBase = 'rounded-[14px] border-2 border-dashed bg-white transition'
const vacia = 'border-[#D6CDD3] hover:border-[#7A426E] hover:bg-[#FCFAF2]'
const sobre = 'border-[#7A426E] bg-[#F5EDF3]'
const elegida = 'border-[#9CB557] bg-[#F7FAEF]'
const quitar = 'inline-flex items-center gap-1.5 rounded-[10px] border border-[#D6CDD3] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#8B2C41] hover:bg-[#FCF1F3]'

function tamano(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function IconoArchivo({ nombre }) {
  const bajo = (nombre || '').toLowerCase()
  if (bajo.endsWith('.png') || bajo.endsWith('.jpg') || bajo.endsWith('.jpeg')) {
    return <IconPhoto size={18} aria-hidden stroke={1.5} />
  }
  return <IconFileText size={18} aria-hidden stroke={1.5} />
}

// Prominent file picker shared by the patient's evidence form and the specialist's
// activity/resource forms: click anywhere or drop a file; the parent owns the File.
export default function SelectorArchivo({
  id,
  archivo,
  onCambio,
  etiqueta = 'Archivo',
  ayuda,
  cargando = false,
  disabled = false,
  required = false,
  nombre,
  onInvalid,
  onInput,
}) {
  const inputRef = useRef(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [aviso, setAviso] = useState('')
  const bloqueado = disabled || cargando

  function elegir(file) {
    if (!file) return
    const extension = (file.name.split('.').pop() || '').toLowerCase()
    if (!EXTENSIONES.includes(extension)) {
      setAviso('Solo se aceptan imágenes PNG o JPG, y archivos PDF.')
      return
    }
    if (file.size > MAX_BYTES) {
      setAviso(`El archivo supera los ${uploadLimitMB()} MB permitidos.`)
      return
    }
    setAviso('')
    onCambio(file)
  }

  function abrir() {
    if (!bloqueado && inputRef.current) inputRef.current.click()
  }

  function soltar(event) {
    event.preventDefault()
    setArrastrando(false)
    if (bloqueado) return
    elegir(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0])
  }

  return (
    <div>
      <p className="mb-1.5 block text-[12px] font-semibold text-[#40373C]">{etiqueta}</p>
      <div
        role="button"
        tabIndex={bloqueado ? -1 : 0}
        aria-label={`Elegir archivo: ${etiqueta}`}
        aria-disabled={bloqueado || undefined}
        onClick={event => { if (event.target.tagName !== 'INPUT') abrir() }}
        onKeyDown={event => {
          if (bloqueado) return
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); abrir() }
        }}
        onDragOver={event => { event.preventDefault(); if (!bloqueado) setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={soltar}
        className={`${zonaBase} ${bloqueado ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${
          archivo ? elegida : arrastrando ? sobre : vacia}`}
      >
        <input
          ref={inputRef}
          id={id}
          name={nombre}
          type="file"
          accept={ACEPTA}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          disabled={bloqueado}
          required={required && !archivo}
          onInvalid={onInvalid}
          onInput={onInput}
          onChange={event => {
            const file = event.target.files && event.target.files[0]
            event.target.value = '' // allow picking the same file again later
            elegir(file)
            if (file && event.target) event.target.setCustomValidity('')
          }}
        />

        {archivo ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-white text-[#617223]"
                aria-hidden>
                <IconoArchivo nombre={archivo.name} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-[#40373C]">{archivo.name}</span>
                <span className="block text-[11px] text-[#766C72]">
                  {cargando ? 'Subiendo a Google Drive…' : `${tamano(archivo.size)} · listo para subir`}
                </span>
              </span>
            </span>
            <button type="button" className={quitar}
              onClick={event => { event.stopPropagation(); setAviso(''); onCambio(null) }}>
              <IconX size={14} aria-hidden /> Quitar
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-[#F5EDF3] text-[#581E4B]" aria-hidden>
              <IconUpload size={20} stroke={1.5} />
            </span>
            <p className="text-[13px] font-semibold text-[#40373C]">Arrastra tu archivo aquí</p>
            <p className="text-[12px] text-[#766C72]">
              o <span className="font-semibold text-[#581E4B] underline">haz clic para elegirlo</span>
            </p>
            <p className="text-[11px] text-[#766C72]">PNG o JPG · PDF · hasta {uploadLimitMB()} MB</p>
          </div>
        )}
      </div>

      {aviso && <p role="alert" className="mt-1.5 text-[12px] text-[#8B2C41]">{aviso}</p>}
      {ayuda && !aviso && <p className="mt-1.5 text-[11px] leading-relaxed text-[#766C72]">{ayuda}</p>}
    </div>
  )
}
