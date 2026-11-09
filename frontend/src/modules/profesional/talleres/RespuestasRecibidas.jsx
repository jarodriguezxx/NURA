import { useEffect, useState } from 'react'
import { IconArrowLeft, IconExternalLink, IconFileText, IconUpload } from '@tabler/icons-react'
import { evidenceFilePath, fetchSubmissions } from '../../../services/talleres.js'
import ImagenArchivo from '../../../components/ImagenArchivo.jsx'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'

function Peso(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function Cuándo(valor) {
  if (!valor) return ''
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return ''
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(fecha)
}

export default function RespuestasRecibidas({ token, actividad, onVolver }) {
  const [evidencias, setEvidencias] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    fetchSubmissions(token, actividad.id_actividad)
      .then(lista => { if (vigente) { setEvidencias(lista); setError('') } })
      .catch(failure => { if (vigente) { setEvidencias([]); setError(failure.message) } })
    return () => { vigente = false }
  }, [token, actividad.id_actividad])

  return (
    <div className="space-y-5">
      <button type="button" onClick={onVolver} className={actionLink}>
        <IconArrowLeft size={18} aria-hidden /> Volver al taller
      </button>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={eyebrow}>RESPUESTAS RECIBIDAS</p>
            <h2 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">{actividad.titulo}</h2>
          </div>
          <span className={pill}><IconFileText size={14} aria-hidden /> {actividad.tipo}</span>
        </div>
        {actividad.instrucciones && (
          <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-[#766C72]">{actividad.instrucciones}</p>
        )}
        <p className="mt-3 text-[12px] text-[#617223]">
          Cada archivo vive en Google Drive, dentro de la carpeta de esta actividad.
        </p>
      </section>

      {error && <p role="alert" className={errorClass}>{error}</p>}

      {evidencias === null && <p className="text-sm text-[#766C72]">Cargando evidencias…</p>}

      {evidencias !== null && evidencias.length === 0 && (
        <section className={card + ' text-center'}>
          <span className="mx-auto grid size-12 place-items-center rounded-[14px] bg-[#ECEFDF] text-[#617223]" aria-hidden>
            <IconUpload size={22} stroke={1.5} />
          </span>
          <h3 className="mt-4 font-serif text-xl font-semibold text-[#40373C]">Todavía no hay evidencias</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
            Cuando las participantes envíen su archivo aparecerá aquí, con su nombre y el enlace a Drive.
          </p>
        </section>
      )}

      <ul className="space-y-4">
        {(evidencias || []).map(item => (
          <li key={item.id_evidencia} className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#40373C]">{item.paciente}</p>
                <p className="text-[12px] text-[#766C72]">{item.correo}</p>
              </div>
              <span className={pillLavanda}>{Cuándo(item.enviada_en)}</span>
            </div>

            {item.comentario && (
              <p className="mt-3 rounded-[12px] bg-[#FCFAF2] px-4 py-3 text-[13px] leading-relaxed text-[#40373C]">
                {item.comentario}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#ECE4E7] px-4 py-3">
              <span className="flex min-w-0 items-center gap-2 text-[13px] text-[#40373C]">
                <IconFileText size={16} aria-hidden className="shrink-0 text-[#617223]" />
                <span className="truncate">{item.archivo_nombre}</span>
                <small className="shrink-0 text-[11px] text-[#766C72]">{Peso(item.archivo_bytes)}</small>
              </span>
              <a href={item.drive_enlace} target="_blank" rel="noreferrer noopener" className={actionLink}>
                <IconExternalLink size={15} aria-hidden /> Abrir en Drive
              </a>
            </div>

            {(item.archivo_mime || '').startsWith('image/') && (
              <ImagenArchivo token={token}
                src={evidenceFilePath(actividad.id_actividad, item.id_evidencia)}
                alt={`Evidencia de ${item.paciente}: ${item.archivo_nombre}`}
                className="mt-3 max-h-96 w-full rounded-[12px] object-contain bg-[#FCFAF2]" />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
