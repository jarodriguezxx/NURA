import { uploadLimitMB } from '../../../services/uploadLimits.js'
import { etiquetaAbrirActividad } from '../actividades/actividadesTexto.js'
import { actividadTerminada } from '../actividades/vigenciaActividades.js'
import CalendarioActividad from '../../../components/CalendarioActividad.jsx'
import { precioActividad } from '../../../components/precioActividad.js'
import { useEffect, useRef, useState } from 'react'
import {
  IconArrowLeft,
  IconEdit,
  IconExternalLink,
  IconFileText,
  IconSchool,
  IconSearch,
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
import { dateKey } from '../agenda/agendaModel.js'
import ImagenArchivo from '../../../components/ImagenArchivo.jsx'
import { chipConteo, chipDuracion, chipModalidad, chipPalabra } from '../../../components/chips.js'
import SelectorArchivo from '../../../components/SelectorArchivo.jsx'
import ChatFicha from '../../../components/ChatFicha.jsx'
import Ficha, { TIPOS_EVIDENCIA } from '../../../components/Ficha.jsx'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillTerminado = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'

// Chips de datos del curso (duración, palabras clave, modalidad, conteos): un color por tipo.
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

function FechaCorta(iso) {
  if (!iso) return ''
  const [anio, mes, dia] = String(iso).slice(0, 10).split('-').map(Number)
  if (!anio) return ''
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(anio, mes - 1, dia))
}

function Cuándo(valor) {
  if (!valor) return ''
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return ''
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(fecha)
}

function textoBusqueda(valor = '') {
  return String(valor ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-MX')
}

function TarjetaActividad({ tallerItem, onAbrir }) {
  const terminado = tallerItem.estado === 'Cerrado'
  const sesiones = [...(tallerItem.calendario || [])]
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
  const proxima = sesiones.find(sesion => sesion.fecha >= dateKey(new Date()))
  return (
    <article className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={pill}><IconSchool size={14} aria-hidden /> {tallerItem.tipo_programa}</span>
        {terminado && <span className={pillTerminado}>Terminado</span>}
      </div>
      <h3 className="mt-4 break-words font-serif text-lg font-semibold leading-snug text-[#40373C]">{tallerItem.nombre}</h3>
      {tallerItem.descripcion && (
        <p className="mt-2 break-words text-[13px] leading-relaxed text-[#766C72]">{tallerItem.descripcion}</p>
      )}
      {(tallerItem.palabras_clave || []).length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {tallerItem.palabras_clave.map(palabra => (
            <li key={palabra} className={chipPalabra}>{palabra}</li>
          ))}
        </ul>
      )}
      <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
        <li className={chipDuracion}>
          {Fecha(tallerItem.fecha_inicio)}{tallerItem.hora_inicio && ` a las ${tallerItem.hora_inicio.slice(0, 5)} (Mazatlán)`}{tallerItem.fecha_fin ? ` → ${Fecha(tallerItem.fecha_fin)}` : ''}
        </li>
        <li className={chipModalidad}>{tallerItem.modalidad}</li>
        {sesiones.length > 0 && (
          <li className={chipConteo}>
            {sesiones.length} {sesiones.length === 1 ? 'sesión' : 'sesiones'}
            {proxima ? ` · próxima ${FechaCorta(proxima.fecha)} · ${proxima.modalidad}` : ''}
          </li>
        )}
        <li className={chipConteo}>
          {tallerItem.actividades} fichas
        </li>
      </ul>
      <button type="button" className={actionLink + ' mt-4'} onClick={onAbrir}>
        {terminado ? 'Ver actividad (solo lectura) →' : `${etiquetaAbrirActividad(tallerItem.tipo_programa)} →`}
      </button>
    </article>
  )
}

// One evidence row of the patient's own: inline preview, comment editing and
// removal (Drive first). Only the owner ever sees these actions; a closed course
// freezes everything, so `cerrado` hides the write actions entirely.
function FilaEnvio({ token, envio, onCambio, cerrado = false }) {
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

      {!editando && !cerrado && (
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

export default function MisTalleres({ token, onExplore, actividadInicial, fichaInicial = null, onAbrirListado }) {
  const [talleres, setTalleres] = useState(null)
  const [vista, setVista] = useState('Vigentes')
  const [busqueda, setBusqueda] = useState('')
  const [tipo, setTipo] = useState('')
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const [tallerId, setTallerId] = useState(actividadInicial ?? null)
  const [taller, setTaller] = useState(null)
  const [formulario, setFormulario] = useState(null) // { id_actividad, comentario, archivo }
  const [enviando, setEnviando] = useState(false)
  const [revision, setRevision] = useState(0)
  const [actualizando, setActualizando] = useState(false)
  const detalleVersion = useRef(0)

  useEffect(() => {
    let vigente = true
    fetchWorkshops(token)
      .then(lista => { if (vigente) { setTalleres(lista); setError('') } })
      .catch(failure => { if (vigente) { setTalleres([]); setError(failure.message) } })
    return () => { vigente = false }
  }, [token])

  useEffect(() => {
    const version = ++detalleVersion.current
    if (tallerId === null) { setTaller(null); setActualizando(false); return }
    let vigente = true
    setTaller(actual => actual?.id === tallerId ? actual : null)
    setActualizando(true)
    fetchWorkshop(token, tallerId)
      .then(detalle => { if (vigente && version === detalleVersion.current) { setTaller(detalle); setError('') } })
      .catch(failure => { if (vigente && version === detalleVersion.current) setError(failure.message) })
      .finally(() => { if (vigente && version === detalleVersion.current) setActualizando(false) })
    return () => { vigente = false }
  }, [token, tallerId, revision])

  // Entrada desde el calendario del Inicio: resalta y enfoca la ficha pedida.
  useEffect(() => {
    if (tallerId === null || fichaInicial === null || actualizando) return
    if (!(taller?.actividades || []).some(item => item.id_actividad === fichaInicial)) return
    const nodo = document.getElementById(`ficha-${fichaInicial}`)
    nodo?.scrollIntoView({ block: 'center' })
    nodo?.focus({ preventScroll: true })
  }, [tallerId, fichaInicial, taller, actualizando])

  useEffect(() => {
    if (tallerId === null || formulario || enviando || actualizando) return
    function actualizarAlVolver() {
      if (document.visibilityState === 'visible') setRevision(valor => valor + 1)
    }
    window.addEventListener('focus', actualizarAlVolver)
    document.addEventListener('visibilitychange', actualizarAlVolver)
    return () => {
      window.removeEventListener('focus', actualizarAlVolver)
      document.removeEventListener('visibilitychange', actualizarAlVolver)
    }
  }, [tallerId, formulario, enviando, actualizando])

  async function recargar() {
    const version = ++detalleVersion.current
    setActualizando(true)
    try {
      const detalle = await fetchWorkshop(token, tallerId)
      if (version === detalleVersion.current) setTaller(detalle)
    } finally {
      if (version === detalleVersion.current) setActualizando(false)
    }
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

  function volverAlListado() {
    setTallerId(null)
    setError('')
    setExito('')
    onAbrirListado?.()
  }

  if (tallerId !== null) {
    if (!taller) return <div className="space-y-3">
      <button type="button" className={actionLink} onClick={volverAlListado}>Volver a mis actividades</button>
      <p role={error ? 'alert' : 'status'} className="text-sm text-[#766C72]">{error || 'Cargando el curso…'}</p>
      {error && <button type="button" className={ghost} disabled={actualizando} onClick={() => setRevision(valor => valor + 1)}>Actualizar contenido</button>}
    </div>
    const cerrado = taller.estado === 'Cerrado'
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={volverAlListado} className={actionLink}>
          <IconArrowLeft size={18} aria-hidden /> Volver a mis actividades
        </button>
          <button type="button" className={ghost} disabled={actualizando || enviando || Boolean(formulario)}
            onClick={() => setRevision(valor => valor + 1)}>
            {actualizando ? 'Actualizando…' : 'Actualizar contenido'}
          </button>
        </div>

        <section className={banner}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={eyebrow}>{taller.tipo_programa}{cerrado && ' · Historial'}</p>
            <span className="flex flex-wrap items-center gap-2">
              {/* Patients never see "Publicado": reaching this detail already means it is. */}
              {cerrado && <span className={pillTerminado}>Terminado</span>}
            </span>
          </div>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">{taller.nombre}</h2>
          {taller.descripcion && <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">{taller.descripcion}</p>}
          {(taller.palabras_clave || []).length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {taller.palabras_clave.map(palabra => (
                <li key={palabra} className={chipPalabra}>{palabra}</li>
              ))}
            </ul>
          )}
          <ul className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
            <li className={chipDuracion}>
              {Fecha(taller.fecha_inicio)}{taller.hora_inicio && ` a las ${taller.hora_inicio.slice(0, 5)} (Mazatlán)`}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
            </li>
            <li className={chipModalidad}>{taller.modalidad}</li>
            <li className={chipConteo}>{precioActividad(taller.precio_centavos)}</li>
            <li className={chipConteo}>
              <IconUsersGroup size={12} aria-hidden className="mr-1 inline" />
              {taller.inscritas} {taller.inscritas === 1 ? 'participante' : 'participantes'}
            </li>
          </ul>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#6F636B]">
            Aquí no hay calificaciones ni fechas límite: practica a tu ritmo y envía tus evidencias cuando quieras.
          </p>
        </section>

        {error && <p role="alert" className={errorClass}>{error}</p>}
        {exito && <p role="status" className={okClass}>{exito}</p>}
        <CalendarioActividad sesiones={taller.calendario} hora={taller.hora_inicio} sede={taller.sede} enlace={taller.enlace} />
        {cerrado && <p className={okClass}>
          Esta actividad terminó: el historial queda congelado tal como lo viviste. Puedes consultar los materiales
          y tus evidencias, pero ya no editarlos ni borrarlos.
        </p>}

        <ul className="space-y-5">
          {(taller.actividades || []).map(actividad => {
            const misEnvios = actividad.mis_envios || []
            const activo = formulario && formulario.id_actividad === actividad.id_actividad
            return (
              <li key={actividad.id_actividad} id={`ficha-${actividad.id_actividad}`} tabIndex={-1}
                className="rounded-[26px] focus:outline-2 focus:outline-offset-4 focus:outline-lila-500">
                <Ficha token={token} ficha={actividad}>
                  {actividad.tipo === 'Chat' && (
                    <ChatFicha token={token} idActividad={actividad.id_actividad} cerrado={cerrado} />
                  )}

                  {misEnvios.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {misEnvios.map(envio => (
                        <FilaEnvio key={envio.id_evidencia} token={token} envio={envio}
                          onCambio={recargar} cerrado={cerrado} />
                      ))}
                    </ul>
                  )}

                  {!actividad.permite_archivo && TIPOS_EVIDENCIA.includes(actividad.tipo) && (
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
                        etiqueta={`Archivo (imagen PNG/JPG o PDF, hasta ${uploadLimitMB()} MB)`}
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
                </Ficha>
              </li>
            )
          })}
        </ul>

        {!(taller.actividades || []).length && (
          <section className={card + ' text-center'}>
            <h3 className="font-serif text-xl font-semibold text-[#40373C]">Todavía no hay actividades</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
              Cuando tu especialista publique la primera ficha aparecerá aquí, con sus instrucciones.
            </p>
          </section>
        )}
      </div>
    )
  }

  const inscritas = (talleres || []).filter(actividad => actividad.inscrito)
  const verHistorial = vista === 'Historial'
  const actividades = inscritas.filter(actividad => verHistorial
    ? actividad.estado === 'Cerrado'
    : !actividadTerminada(actividad))
  const tipos = [...new Set(actividades.map(actividad => actividad.tipo_programa))]
    .sort((a, b) => a.localeCompare(b, 'es-MX'))
  const termino = textoBusqueda(busqueda.trim())
  const resultados = actividades.filter(actividad => {
    const campos = [actividad.nombre, actividad.descripcion, ...(actividad.palabras_clave || [])]
    return (!tipo || actividad.tipo_programa === tipo) &&
      (!termino || campos.some(campo => textoBusqueda(campo).includes(termino)))
  })

  return (
    <div className="space-y-5">
      <nav aria-label="Estado de mis actividades"
        className="flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5">
        {['Vigentes', 'Historial'].map(opcion => (
          <button key={opcion} type="button" aria-pressed={vista === opcion} onClick={() => setVista(opcion)}
            className={'min-h-11 rounded-xl px-4 text-sm font-semibold ' +
              (vista === opcion ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {opcion}
          </button>
        ))}
      </nav>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
        <div>
          <label className={label} htmlFor="mis-actividades-busqueda">Buscar actividad</label>
          <div className="relative">
            <IconSearch size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#766C72]" />
            <input id="mis-actividades-busqueda" type="search" className={input + ' pl-9'}
              value={busqueda} onChange={evento => setBusqueda(evento.target.value)} placeholder="Nombre, descripción o palabra clave" />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="mis-actividades-tipo">Tipo</label>
          <select id="mis-actividades-tipo" className={input} value={tipo} onChange={evento => setTipo(evento.target.value)}>
            <option value="">Todos los tipos</option>
            {tipos.map(opcion => <option key={opcion}>{opcion}</option>)}
          </select>
        </div>
      </div>

      {error && <p role="alert" className={errorClass}>{error}</p>}
      {talleres === null && <p role="status" className="text-sm text-[#766C72]">Cargando tus actividades…</p>}

      {talleres !== null && !error && (
        <section aria-labelledby="mis-actividades-listado" className="space-y-4">
          <h2 id="mis-actividades-listado" className="font-serif text-2xl font-semibold text-[#581E4B]">
            {verHistorial ? 'Actividades terminadas' : 'Actividades vigentes'}
          </h2>
          {resultados.length > 0 ? (
            <div className="grid gap-5 lg:grid-cols-2">
              {resultados.map(actividad => (
                <TarjetaActividad key={actividad.id} tallerItem={actividad}
                  onAbrir={() => { setError(''); setExito(''); setTallerId(actividad.id) }} />
              ))}
            </div>
          ) : (
            <div className={card + ' text-center'}>
              <p role="status" className="font-semibold text-[#40373C]">
                {actividades.length > 0 ? 'No hay actividades con esos filtros.'
                  : verHistorial ? 'Todavía no tienes actividades terminadas.' : 'No tienes inscripciones vigentes.'}
              </p>
              {actividades.length > 0 ? (
                <button type="button" className={actionLink + ' mt-3'} onClick={() => { setBusqueda(''); setTipo('') }}>Limpiar filtros</button>
              ) : !verHistorial && (
                <button type="button" className={actionLink + ' mt-3'} onClick={onExplore}>Ver actividades próximas</button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
