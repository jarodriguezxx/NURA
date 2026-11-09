import { useEffect, useState } from 'react'
import {
  IconArrowLeft,
  IconCheck,
  IconEdit,
  IconExternalLink,
  IconFileText,
  IconSchool,
  IconSend,
  IconTrash,
  IconUsersGroup,
} from '@tabler/icons-react'
import {
  deleteEvidence,
  evidenceFilePath,
  fetchWorkshop,
  fetchWorkshops,
  submitActivity,
  updateEvidence,
} from '../../../services/talleres.js'
import ImagenArchivo from '../../../components/ImagenArchivo.jsx'
import RecursosApoyo from '../../../components/RecursosApoyo.jsx'
import SelectorArchivo from '../../../components/SelectorArchivo.jsx'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillTerminado = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const okClass = 'rounded-[12px] border border-[#DCE7C4] bg-[#F3F7E8] px-4 py-3 text-[13px] text-[#4C5C1B]'
const editarLink = 'inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#581E4B] hover:underline disabled:opacity-60'
const quitarLink = 'inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8B2C41] hover:underline disabled:opacity-60'
const primaryChico = 'inline-flex items-center gap-1.5 rounded-[10px] bg-[#581E4B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#71305F] disabled:opacity-60'
const ghostChico = 'inline-flex items-center gap-1.5 rounded-[10px] border border-[#D6CDD3] px-3 py-1.5 text-[12px] font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'

function Fecha(iso) {
  if (!iso) return 'Sin fecha'
  const [anio, mes, dia] = String(iso).slice(0, 10).split('-').map(Number)
  if (!anio) return 'Sin fecha'
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(anio, mes - 1, dia))
}

function Cuándo(valor) {
  if (!valor) return ''
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return ''
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(fecha)
}

// One workshop card, reused by the active grid and by the history section.
function TarjetaTaller({ tallerItem, onAbrir }) {
  const terminado = tallerItem.estado === 'Cerrado'
  return (
    <article className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={pill}><IconSchool size={14} aria-hidden /> Taller</span>
        <span className="flex flex-wrap items-center gap-2">
          {tallerItem.serie && <span className={pillLavanda}>{tallerItem.serie}</span>}
          <span className={terminado ? pillTerminado : pill}>{terminado ? 'Terminado' : tallerItem.estado}</span>
        </span>
      </div>
      <h3 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{tallerItem.nombre}</h3>
      {tallerItem.descripcion && (
        <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">{tallerItem.descripcion}</p>
      )}
      <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
        <li className="rounded-full border border-[#ECE4E7] bg-[#FCFAF2] px-3 py-1">
          {Fecha(tallerItem.fecha_inicio)}{tallerItem.fecha_fin ? ` → ${Fecha(tallerItem.fecha_fin)}` : ''}
        </li>
        <li className="rounded-full border border-[#ECE4E7] bg-[#FCFAF2] px-3 py-1">{tallerItem.modalidad}</li>
        <li className="rounded-full border border-[#ECE4E7] bg-[#FCFAF2] px-3 py-1">
          {tallerItem.actividades} actividades
        </li>
      </ul>
      <button type="button" className={actionLink + ' mt-4'} onClick={onAbrir}>
        {terminado ? 'Ver taller (solo lectura) →' : 'Abrir taller →'}
      </button>
    </article>
  )
}

// One evidence row of the patient's own: inline preview, comment editing and
// removal (Drive first). Only the owner ever sees these actions.
function FilaEnvio({ token, envio, onCambio }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(envio.comentario || '')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const esImagen = (envio.archivo_mime || '').startsWith('image/')

  async function quitar() {
    const seguro = window.confirm('¿Quitar esta evidencia? El archivo se borrará también de Google Drive.')
    if (!seguro) return
    setError('')
    setOcupado(true)
    try {
      await deleteEvidence(token, envio.id_actividad, envio.id_evidencia)
      await onCambio()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setOcupado(false)
    }
  }

  async function guardar(event) {
    event.preventDefault()
    setError('')
    setOcupado(true)
    try {
      await updateEvidence(token, envio.id_actividad, envio.id_evidencia, { comentario: texto.trim() })
      await onCambio()
      setEditando(false)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <li className="rounded-[12px] border border-[#ECE4E7] px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-[#40373C]">
          <IconFileText size={15} aria-hidden className="shrink-0 text-[#617223]" />
          <span className="truncate">{envio.archivo_nombre}</span>
          <small className="shrink-0 text-[11px] text-[#766C72]">{Cuándo(envio.enviada_en)}</small>
        </span>
        <a href={envio.drive_enlace} target="_blank" rel="noreferrer noopener" className={actionLink}>
          <IconExternalLink size={14} aria-hidden /> Ver en Drive
        </a>
      </div>

      {esImagen && (
        <ImagenArchivo token={token}
          src={evidenceFilePath(envio.id_actividad, envio.id_evidencia)}
          alt={`Evidencia: ${envio.archivo_nombre}`}
          className="mt-2 max-h-72 w-full rounded-[10px] object-contain bg-[#FCFAF2]" />
      )}

      {!editando && envio.comentario && (
        <p className="mt-2 whitespace-pre-line rounded-[10px] bg-[#FCFAF2] px-3 py-2 text-[13px] leading-relaxed text-[#40373C]">
          {envio.comentario}
        </p>
      )}

      {editando && (
        <form onSubmit={guardar} className="mt-2 grid gap-2">
          <label className={label} htmlFor={`editar-comentario-${envio.id_evidencia}`}>
            Comentario (opcional)
          </label>
          <textarea id={`editar-comentario-${envio.id_evidencia}`} rows={3} maxLength={2000} value={texto}
            onChange={event => setTexto(event.target.value)} className={input}
            placeholder="Cuéntanos qué sentiste al hacerla" />
          {error && <p role="alert" className="text-[12px] text-[#8B2C41]">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={primaryChico} disabled={ocupado}>
              {ocupado ? 'Guardando…' : 'Guardar comentario'}
            </button>
            <button type="button" className={ghostChico} disabled={ocupado}
              onClick={() => { setEditando(false); setError(''); setTexto(envio.comentario || '') }}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {!editando && (
        <div className="mt-2 flex flex-wrap gap-4">
          <button type="button" className={editarLink}
            onClick={() => { setError(''); setEditando(true) }}>
            <IconEdit size={14} aria-hidden /> {envio.comentario ? 'Editar comentario' : 'Agregar comentario'}
          </button>
          <button type="button" className={quitarLink} disabled={ocupado} onClick={quitar}>
            <IconTrash size={14} aria-hidden /> Quitar evidencia
          </button>
        </div>
      )}
      {!editando && error && <p role="alert" className="mt-2 text-[12px] text-[#8B2C41]">{error}</p>}
    </li>
  )
}

export default function MisTalleres({ token }) {
  const [talleres, setTalleres] = useState(null)
  const [error, setError] = useState('')
  const [tallerId, setTallerId] = useState(null)
  const [taller, setTaller] = useState(null)
  const [formulario, setFormulario] = useState(null) // { id_actividad, comentario, archivo }
  const [enviando, setEnviando] = useState(false)
  const [exito, setExito] = useState('')

  useEffect(() => {
    let vigente = true
    fetchWorkshops(token)
      .then(lista => { if (vigente) { setTalleres(lista); setError('') } })
      .catch(failure => { if (vigente) { setTalleres([]); setError(failure.message) } })
    return () => { vigente = false }
  }, [token])

  useEffect(() => {
    if (tallerId === null) { setTaller(null); return }
    let vigente = true
    setTaller(null)
    fetchWorkshop(token, tallerId)
      .then(detalle => { if (vigente) { setTaller(detalle); setError('') } })
      .catch(failure => { if (vigente) setError(failure.message) })
    return () => { vigente = false }
  }, [token, tallerId])

  async function recargar() {
    const detalle = await fetchWorkshop(token, tallerId)
    setTaller(detalle)
  }

  async function enviar(event, actividad) {
    event.preventDefault()
    setEnviando(true)
    setError('')
    setExito('')
    try {
      const resultado = await submitActivity(token, actividad.id_actividad, {
        archivo: formulario.archivo,
        comentario: formulario.comentario,
      })
      setExito(`Evidencia enviada: ${resultado.archivo}. Ya está en la carpeta de la actividad.`)
      setFormulario(null)
      await recargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setEnviando(false)
    }
  }

  if (tallerId !== null) {
    if (!taller) return <p className="text-sm text-[#766C72]">{error || 'Cargando taller…'}</p>
    const cerrado = taller.estado === 'Cerrado'
    // Only other editions this patient enrolled in, never someone else's workshops.
    const otrasEdiciones = (talleres || []).filter(item => item.id !== taller.id && taller.tema && item.tema
      && String(item.tema).trim().toLowerCase() === String(taller.tema).trim().toLowerCase())
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => { setTallerId(null); setError(''); setExito('') }} className={actionLink}>
          <IconArrowLeft size={18} aria-hidden /> Volver a mis talleres
        </button>

        <section className={banner}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={eyebrow}>{cerrado ? 'MI TALLER · HISTORIAL' : 'MI TALLER'}</p>
            <span className="flex flex-wrap items-center gap-2">
              {taller.serie && <span className={pillTerminado}>{taller.serie}</span>}
              <span className={taller.estado === 'Publicado' ? pill : pillLavanda}>{taller.estado}</span>
            </span>
          </div>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">{taller.nombre}</h2>
          {taller.descripcion && <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">{taller.descripcion}</p>}
          {otrasEdiciones.length > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-[#6F636B]">
              Otras ediciones en las que estás:
              {otrasEdiciones.map(otra => (
                <button key={otra.id} type="button" className={actionLink}
                  onClick={() => { setError(''); setExito(''); setTallerId(otra.id) }}>
                  {otra.serie || otra.nombre} →
                </button>
              ))}
            </p>
          )}
          <ul className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
            <li className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1">
              {Fecha(taller.fecha_inicio)}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
            </li>
            <li className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1">{taller.modalidad}</li>
            <li className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1">
              <IconUsersGroup size={12} aria-hidden className="mr-1 inline" />
              {(taller.participantes || []).length} participantes
            </li>
          </ul>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#6F636B]">
            Aquí no hay calificaciones ni fechas límite: practica a tu ritmo y envía tus evidencias cuando quieras.
          </p>
        </section>

        {error && <p role="alert" className={errorClass}>{error}</p>}
        {exito && <p role="status" className={okClass}>{exito}</p>}
        {cerrado && <p className={okClass}>Este taller terminó: lo conservas aquí como referencia y puedes consultar tus evidencias enviadas.</p>}

        <ul className="space-y-5">
          {(taller.actividades || []).map(actividad => {
            const misEnvios = actividad.mis_envios || []
            const activo = formulario && formulario.id_actividad === actividad.id_actividad
            return (
              <li key={actividad.id_actividad} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-[#40373C]">
                    <IconSchool size={17} aria-hidden className="text-[#617223]" />
                    {actividad.titulo}
                    <span className={pill}>{actividad.tipo}</span>
                  </p>
                  {misEnvios.length > 0 && <span className={pillLavanda}><IconCheck size={13} aria-hidden /> Enviada</span>}
                </div>

                {actividad.instrucciones && (
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#6F636B]">
                    {actividad.instrucciones}
                  </p>
                )}

                <RecursosApoyo token={token} recursos={actividad.recursos} />

                {misEnvios.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {misEnvios.map(envio => (
                      <FilaEnvio key={envio.id_evidencia} token={token} envio={envio} onCambio={recargar} />
                    ))}
                  </ul>
                )}

                {!actividad.permite_archivo && (
                  <p className="mt-4 text-[13px] text-[#766C72]">Esta actividad no admite archivos.</p>
                )}

                {actividad.permite_archivo && actividad.estado === 'Activa' && !cerrado && !activo && (
                  <button type="button" className={primary + ' mt-4'}
                    onClick={() => setFormulario({ id_actividad: actividad.id_actividad, comentario: '', archivo: null })}>
                    <IconSend size={17} aria-hidden /> {misEnvios.length ? 'Enviar otra evidencia' : 'Enviar mi evidencia'}
                  </button>
                )}

                {activo && (
                  <form onSubmit={event => enviar(event, actividad)} className="mt-4 grid gap-4 rounded-[16px] bg-[#FCFAF2] p-4">
                    <SelectorArchivo
                      id={`archivo-${actividad.id_actividad}`}
                      etiqueta="Archivo (imagen PNG/JPG o PDF, hasta 10 MB)"
                      archivo={formulario.archivo}
                      onCambio={archivo => setFormulario(previo => ({ ...previo, archivo }))}
                    />
                    <div>
                      <label className={label} htmlFor={`comentario-${actividad.id_actividad}`}>
                        Comentario (opcional)
                      </label>
                      <textarea id={`comentario-${actividad.id_actividad}`} rows={3} maxLength={2000}
                        value={formulario.comentario}
                        onChange={event => setFormulario(previo => ({ ...previo, comentario: event.target.value }))}
                        className={input} placeholder="Cuéntanos qué sentiste al hacerla" />
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button type="submit" className={primary} disabled={enviando || !formulario.archivo}>
                        <IconSend size={17} aria-hidden />
                        {enviando ? 'Enviando a Drive…' : 'Publicar actividad y archivo'}
                      </button>
                      <button type="button" className={ghost}
                        onClick={() => { setFormulario(null); setError('') }}>
                        Cancelar
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#766C72]">
                      Tu archivo se sube a Google Drive dentro de la carpeta de esta actividad. Solo tú y las
                      especialistas pueden verlo desde ahí.
                    </p>
                  </form>
                )}
              </li>
            )
          })}
        </ul>

        {!(taller.actividades || []).length && (
          <section className={card + ' text-center'}>
            <h3 className="font-serif text-xl font-semibold text-[#40373C]">Todavía no hay actividades</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
              Cuando tu especialista cree la primera actividad aparecerá aquí, con sus instrucciones.
            </p>
          </section>
        )}
      </div>
    )
  }

  const vigentes = (talleres || []).filter(item => item.estado !== 'Cerrado')
  const historial = (talleres || []).filter(item => item.estado === 'Cerrado')

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>MIS TALLERES</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Practica a tu ritmo</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Estos son los talleres en los que estás inscrita. En cada uno encuentras actividades para practicar y
          enviar tus evidencias, sin evaluaciones ni fechas límite.
        </p>
      </section>

      {error && <p role="alert" className={errorClass}>{error}</p>}

      {talleres === null && <p className="text-sm text-[#766C72]">Cargando tus talleres…</p>}

      {talleres !== null && talleres.length === 0 && (
        <section className={card + ' text-center'}>
          <span className="mx-auto grid size-12 place-items-center rounded-[14px] bg-[#ECEFDF] text-[#617223]" aria-hidden>
            <IconSchool size={22} stroke={1.5} />
          </span>
          <h3 className="mt-4 font-serif text-xl font-semibold text-[#40373C]">Aún no estás en un taller</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
            Pídele a tu especialista que te inscriba en uno y aquí aparecerán sus actividades.
          </p>
        </section>
      )}

      {vigentes.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          {vigentes.map(tallerItem => (
            <TarjetaTaller key={tallerItem.id} tallerItem={tallerItem}
              onAbrir={() => { setError(''); setExito(''); setTallerId(tallerItem.id) }} />
          ))}
        </div>
      )}

      {historial.length > 0 && (
        <section aria-labelledby="historial-title" className="space-y-4 pt-2">
          <div>
            <p className={eyebrow}>HISTORIAL</p>
            <h3 id="historial-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
              Talleres terminados
            </h3>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#766C72]">
              Se conservan como referencia futura: puedes volver a ver sus instrucciones, recursos de apoyo y tus
              propias evidencias.
            </p>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            {historial.map(tallerItem => (
              <TarjetaTaller key={tallerItem.id} tallerItem={tallerItem}
                onAbrir={() => { setError(''); setExito(''); setTallerId(tallerItem.id) }} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
