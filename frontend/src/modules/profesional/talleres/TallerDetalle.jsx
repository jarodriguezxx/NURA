import { useCallback, useEffect, useState } from 'react'
import {
  IconArrowLeft,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconFileText,
  IconPaperclip,
  IconPencil,
  IconPlus,
  IconSchool,
  IconTrash,
  IconUsersGroup,
} from '@tabler/icons-react'
import {
  createActivity,
  createResource,
  deleteActivity,
  enrollPatient,
  fetchPatients,
  fetchWorkshop,
  unrollPatient,
  updateActivity,
} from '../../../services/talleres.js'
import TallerForm from './TallerForm.jsx'
import RespuestasRecibidas from './RespuestasRecibidas.jsx'
import RecursosActividad from './RecursosActividad.jsx'
import BuscarPaciente from './BuscarPaciente.jsx'
import SelectorArchivo from '../../../components/SelectorArchivo.jsx'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillGris = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const avisoClass = 'rounded-[12px] border border-[#DCE7C4] bg-[#F3F7E8] px-4 py-3 text-[13px] text-[#4C5C1B]'

const VACIA_ACTIVIDAD = { titulo: '', instrucciones: '', tipo: 'Actividad', permite_archivo: true, estado: 'Borrador', archivo: null }

// Free text resolution: exact match on name, alias or email (accents and case ignored).
function normalizar(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

// Only Activa activities reach the patients; drafts stay gray, disabled ones lavender.
function estadoClase(estado) {
  if (estado === 'Activa') return pill
  if (estado === 'Borrador') return pillGris
  return pillLavanda
}

function Fecha(iso) {
  if (!iso) return 'Sin fecha'
  const [anio, mes, dia] = String(iso).slice(0, 10).split('-').map(Number)
  if (!anio) return 'Sin fecha'
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(anio, mes - 1, dia))
}

export default function TallerDetalle({ token, tallerId, onVolver }) {
  const [taller, setTaller] = useState(null)
  const [pacientes, setPacientes] = useState([])
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [editando, setEditando] = useState(false)
  const [correo, setCorreo] = useState('')
  const [elegido, setElegido] = useState(null) // paciente elegida del autocompletado
  const [inscribiendo, setInscribiendo] = useState(false)
  const [formActividad, setFormActividad] = useState(null) // { ...VACIA_ACTIVIDAD, id_actividad al editar }
  const [guardandoActividad, setGuardandoActividad] = useState(false)
  const [respuestas, setRespuestas] = useState(null) // actividad seleccionada
  const [recursosDe, setRecursosDe] = useState(null) // id_actividad con el panel de recursos abierto

  const cargar = useCallback(async () => {
    try {
      const detalle = await fetchWorkshop(token, tallerId)
      setTaller(detalle)
      setError('')
    } catch (failure) {
      setError(failure.message)
    }
  }, [token, tallerId])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    fetchPatients(token).then(setPacientes).catch(() => setPacientes([]))
  }, [token])

  // The specialist may pick a suggestion (id), type a full email, or type a name/alias
  // exactly as it appears in the list; anything else is rejected with a clear message.
  function inscribible() {
    if (elegido) return { id_paciente: elegido.id }
    const texto = correo.trim()
    if (texto.includes('@')) return { correo: texto }
    const coincidencia = pacientes.find(item => normalizar(item.nombre) === normalizar(texto)
      || (item.pseudonimo && normalizar(item.pseudonimo) === normalizar(texto.replace(/^@/, ''))))
    if (coincidencia) return { id_paciente: coincidencia.id }
    return null
  }

  async function inscribir(event) {
    event.preventDefault()
    setInscribiendo(true)
    setError('')
    setAviso('')
    const destino = inscribible()
    if (!destino) {
      setInscribiendo(false)
      setError('Elige a una paciente de la lista o escribe su correo electrónico completo.')
      return
    }
    try {
      const nueva = await enrollPatient(token, tallerId, destino)
      setAviso(`${nueva.nombre} ya está inscrita en el taller.`)
      setCorreo('')
      setElegido(null)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setInscribiendo(false)
    }
  }

  async function quitar(id, nombre) {
    setError('')
    setAviso('')
    try {
      await unrollPatient(token, tallerId, id)
      setAviso(`Se dio de baja a ${nombre}.`)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    }
  }

  async function guardarActividad(event) {
    event.preventDefault()
    setGuardandoActividad(true)
    setError('')
    setAviso('')
    const archivoAdjunto = formActividad.archivo || null
    const payload = {
      titulo: formActividad.titulo.trim(),
      instrucciones: (formActividad.instrucciones || '').trim() || null,
      tipo: formActividad.tipo,
      permite_archivo: Boolean(formActividad.permite_archivo),
      estado: formActividad.estado,
    }
    try {
      const guardada = formActividad.id_actividad
        ? await updateActivity(token, formActividad.id_actividad, payload)
        : await createActivity(token, tallerId, payload)
      if (archivoAdjunto) {
        try {
          // The file travels together with the activity, right after it is saved.
          await createResource(token, guardada.id_actividad, archivoAdjunto)
        } catch (subida) {
          // The activity is already saved: say so and keep the rest usable.
          setError(`La actividad se guardó, pero el archivo no se pudo subir: ${subida.message}`)
          setFormActividad(null)
          await cargar()
          return
        }
        setAviso('Actividad guardada: su archivo de apoyo ya está en la carpeta de Drive.')
      }
      setFormActividad(null)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setGuardandoActividad(false)
    }
  }

  async function alternarEstado(actividad) {
    const destino = actividad.estado === 'Activa' ? 'Deshabilitada' : 'Activa'
    setError('')
    setAviso('')
    try {
      await updateActivity(token, actividad.id_actividad, { estado: destino })
      setAviso(destino === 'Activa'
        ? `«${actividad.titulo}» ya está activa: las participantes pueden verla y enviar sus evidencias.`
        : `«${actividad.titulo}» quedó deshabilitada y ya no aparece para las participantes.`)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    }
  }

  async function eliminarActividad(actividad) {
    const seguro = window.confirm(`¿Eliminar la actividad «${actividad.titulo}»? Esta acción no se puede deshacer.`)
    if (!seguro) return
    setError('')
    setAviso('')
    try {
      await deleteActivity(token, actividad.id_actividad)
      if (recursosDe === actividad.id_actividad) setRecursosDe(null)
      setAviso(`Se eliminó la actividad «${actividad.titulo}».`)
      await cargar()
    } catch (failure) {
      // 409: ya hay evidencias; la solución sugerida es deshabilitar en su lugar.
      setError(failure.message)
    }
  }

  if (respuestas) {
    return <RespuestasRecibidas token={token} actividad={respuestas} onVolver={() => { setRespuestas(null); cargar() }} />
  }

  if (editando && taller) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setEditando(false)} className={actionLink}>
          <IconArrowLeft size={18} aria-hidden /> Volver al taller
        </button>
        <TallerForm token={token} taller={taller} onGuardado={() => { setEditando(false); cargar() }}
          onCancel={() => setEditando(false)} />
      </div>
    )
  }

  if (!taller) {
    return <p className="text-sm text-[#766C72]">{error || 'Cargando taller…'}</p>
  }

  const inscritos = new Set((taller.participantes || []).map(item => item.id))
  const disponibles = pacientes.filter(item => !inscritos.has(item.id))
  const lleno = (taller.participantes || []).length >= taller.cupo_maximo

  return (
    <div className="space-y-5">
      <button type="button" onClick={onVolver} className={actionLink}>
        <IconArrowLeft size={18} aria-hidden /> Volver a mis talleres
      </button>

      <section className={banner}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={eyebrow}>ADMINISTRAR TALLER</p>
          <span className="flex flex-wrap items-center gap-2">
            {taller.serie && <span className={pillGris}>{taller.serie}</span>}
            <span className={taller.estado === 'Publicado' ? pill : pillLavanda}>{taller.estado}</span>
          </span>
        </div>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">{taller.nombre}</h2>
        {taller.descripcion && <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">{taller.descripcion}</p>}
        <ul className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
          <li className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1">
            {Fecha(taller.fecha_inicio)}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
          </li>
          <li className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1">{taller.modalidad}</li>
          <li className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1">
            {(taller.participantes || []).length}/{taller.cupo_maximo} participantes
          </li>
        </ul>
        <button type="button" className={ghost + ' mt-5'} onClick={() => setEditando(true)}>
          <IconPencil size={16} aria-hidden /> Editar datos del taller
        </button>
      </section>

      {error && <p role="alert" className={errorClass}>{error}</p>}
      {aviso && <p role="status" className={avisoClass}>{aviso}</p>}

      <section className={card} aria-labelledby="participantes-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={eyebrow}>PARTICIPANTES</p>
            <h3 id="participantes-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
              Quiénes están en el taller
            </h3>
          </div>
          <span className={pillLavanda}><IconUsersGroup size={14} aria-hidden /> {taller.cupo_maximo} cupos</span>
        </div>

        <form onSubmit={inscribir} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <label className={label} htmlFor="inscribir-correo">Inscribir a una paciente</label>
            <BuscarPaciente
              id="inscribir-correo"
              pacientes={disponibles}
              valor={correo}
              elegido={elegido}
              disabled={inscribiendo || lleno}
              onCambiar={texto => {
                setCorreo(texto)
                if (elegido && texto !== elegido.correo) setElegido(null)
              }}
              onElegir={paciente => { setElegido(paciente); setCorreo(paciente.correo) }}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#766C72]">
              {elegido
                ? <>Se inscribirá a <b className="text-[#40373C]">{elegido.nombre}</b> ({elegido.correo}).</>
                : 'Busca por nombre, alias o correo: la dirección se autocompleta al elegir.'}
            </p>
          </div>
          <button type="submit" className={primary} disabled={inscribiendo || lleno}>
            {inscribiendo ? 'Inscribiendo…' : 'Inscribir'}
          </button>
        </form>
        {lleno && <p className="mt-2 text-[12px] text-[#766C72]">El taller ya alcanzó su cupo máximo.</p>}

        <ul className="mt-5 divide-y divide-[#ECE4E7]">
          {(taller.participantes || []).map(item => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#40373C]">{item.nombre}</p>
                <p className="truncate text-[12px] text-[#766C72]">{item.correo}</p>
              </div>
              <button type="button" className={actionLink} onClick={() => quitar(item.id, item.nombre)}>
                <IconTrash size={15} aria-hidden /> Dar de baja
              </button>
            </li>
          ))}
          {!(taller.participantes || []).length && (
            <li className="py-4 text-sm text-[#766C72]">Todavía no hay participantes inscritas.</li>
          )}
        </ul>
      </section>

      <section className={card} aria-labelledby="actividades-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={eyebrow}>ACTIVIDADES</p>
            <h3 id="actividades-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
              Prácticas y autoevaluaciones
            </h3>
          </div>
          <button type="button" className={primary} onClick={() => setFormActividad(formActividad ? null : { ...VACIA_ACTIVIDAD })}>
            <IconPlus size={18} aria-hidden /> Crear actividad
          </button>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
          Prepara las actividades con antelación (nacen en borrador y solo tú las ves) y habilítalas conforme avanza
          el taller. Puedes adjuntarles recursos de apoyo: PDF, imágenes o videos. Sin calificaciones ni fechas límite.
        </p>

        {formActividad && (
          <form onSubmit={guardarActividad} className="mt-5 grid gap-4 rounded-[16px] bg-[#FCFAF2] p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="actividad-titulo">Título</label>
              <input id="actividad-titulo" required minLength={3} maxLength={160} value={formActividad.titulo}
                onChange={event => setFormActividad(previo => ({ ...previo, titulo: event.target.value }))}
                className={input} placeholder="Ej. Reporte del plato del buen comer" />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="actividad-instrucciones">Instrucciones</label>
              <textarea id="actividad-instrucciones" rows={3} maxLength={5000} value={formActividad.instrucciones}
                onChange={event => setFormActividad(previo => ({ ...previo, instrucciones: event.target.value }))}
                className={input} placeholder="Qué esperas y cómo pueden enviarlo" />
            </div>
            <div>
              <label className={label} htmlFor="actividad-tipo">Tipo</label>
              <select id="actividad-tipo" value={formActividad.tipo}
                onChange={event => setFormActividad(previo => ({ ...previo, tipo: event.target.value }))}
                className={input}>
                <option>Actividad</option><option>Autoevaluación</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-start gap-2 rounded-[12px] bg-white px-3 py-2.5 text-[12px] text-[#40373C]">
                <input type="checkbox" checked={formActividad.permite_archivo}
                  onChange={event => setFormActividad(previo => ({ ...previo, permite_archivo: event.target.checked }))} />
                <span>Admite archivo (imagen o PDF)</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="actividad-estado">Estado</label>
              <select id="actividad-estado" value={formActividad.estado}
                onChange={event => setFormActividad(previo => ({ ...previo, estado: event.target.value }))}
                className={input}>
                <option>Borrador</option><option>Activa</option><option>Deshabilitada</option>
              </select>
              <small className="mt-1.5 block text-[11px] text-[#766C72]">
                Solo las actividades activas aparecen a las participantes inscritas; deja el resto en borrador
                hasta que toque habilitarlas.
              </small>
            </div>
            <div className="sm:col-span-2">
              <SelectorArchivo
                id="actividad-archivo-adjunto"
                etiqueta="Archivo de apoyo (opcional)"
                ayuda="Se sube a Google Drive junto con la actividad al guardar; después puedes agregar más desde «Recursos»."
                archivo={formActividad.archivo || null}
                onCambio={archivo => setFormActividad(previo => ({ ...previo, archivo }))}
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-3 border-t border-[#ECE4E7] pt-3">
              <button type="submit" className={primary} disabled={guardandoActividad}>
                {guardandoActividad
                  ? (formActividad.archivo ? 'Guardando y subiendo…' : 'Guardando…')
                  : formActividad.id_actividad ? 'Guardar cambios' : 'Crear actividad'}
              </button>
              <button type="button" className={ghost} onClick={() => setFormActividad(null)}>Cancelar</button>
            </div>
          </form>
        )}

        <ul className="mt-5 divide-y divide-[#ECE4E7]">
          {(taller.actividades || []).map(actividad => (
            <li key={actividad.id_actividad} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#40373C]">
                    <IconSchool size={15} aria-hidden className="text-[#617223]" />
                    {actividad.titulo}
                    <span className={pill}>{actividad.tipo}</span>
                    <span className={estadoClase(actividad.estado)}>{actividad.estado}</span>
                    {!actividad.permite_archivo && <span className={pillLavanda}>Sin archivo</span>}
                    {(actividad.recursos || []).length > 0 && (
                      <span className={pillGris}>
                        {actividad.recursos.length} recurso{actividad.recursos.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </p>
                  {actividad.instrucciones && (
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#766C72]">{actividad.instrucciones}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-[12px] text-[#766C72]">{actividad.envios} evidencias</span>
                  <button type="button" className={actionLink} onClick={() => setRespuestas(actividad)}>
                    <IconFileText size={15} aria-hidden /> Ver respuestas
                  </button>
                  <button type="button" className={actionLink}
                    onClick={() => { setError(''); setFormActividad({ ...actividad, archivo: null }) }}>
                    <IconPencil size={15} aria-hidden /> Editar
                  </button>
                  <button type="button" className={actionLink} onClick={() => alternarEstado(actividad)}>
                    {actividad.estado === 'Activa'
                      ? <><IconEyeOff size={15} aria-hidden /> Deshabilitar</>
                      : <><IconEye size={15} aria-hidden /> Habilitar</>}
                  </button>
                  <button type="button" className={actionLink}
                    onClick={() => setRecursosDe(recursosDe === actividad.id_actividad ? null : actividad.id_actividad)}>
                    <IconPaperclip size={15} aria-hidden />
                    {recursosDe === actividad.id_actividad ? 'Cerrar recursos' : 'Recursos'}
                  </button>
                  <button type="button" className={actionLink} onClick={() => eliminarActividad(actividad)}>
                    <IconTrash size={15} aria-hidden /> Eliminar
                  </button>
                </div>
              </div>
              {recursosDe === actividad.id_actividad && (
                <RecursosActividad token={token} actividad={actividad}
                  onCambio={cargar} onCerrar={() => setRecursosDe(null)} />
              )}
            </li>
          ))}
          {!(taller.actividades || []).length && (
            <li className="py-4 text-sm text-[#766C72]">
              Sin actividades todavía. Crea la primera para que las participantes tengan dónde practicar.
            </li>
          )}
        </ul>
        {(taller.actividades || []).length > 0 && (
          <p className="mt-4 flex items-center gap-2 text-[12px] text-[#617223]">
            <IconCheck size={14} aria-hidden /> Las evidencias se guardan en Google Drive, una carpeta por actividad.
          </p>
        )}
      </section>
    </div>
  )
}
