import { useCallback, useEffect, useState } from 'react'
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconFileText,
  IconMessageCircle,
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
  decideRequest,
  duplicateWorkshop,
  exportDossier,
  fetchWorkshop,
  reorderActivities,
  unrollPatient,
  updateActivity,
} from '../../../services/talleres.js'
import TallerForm from './TallerForm.jsx'
import RespuestasRecibidas from './RespuestasRecibidas.jsx'
import RecursosActividad from './RecursosActividad.jsx'
import SelectorArchivo from '../../../components/SelectorArchivo.jsx'
import PagosActividad from './PagosActividad.jsx'
import CalendarioActividad from '../../../components/CalendarioActividad.jsx'
import { precioActividad } from '../../../components/precioActividad.js'
import { avisoReservaPago, fechaHoraPago, fechaPagoDia } from '../../../components/plazoPagoActividad.js'
import { ZONA_ETIQUETA } from '../../../components/zonaHoraria.js'
import VistaPreviaCurso from '../../../components/VistaPreviaCurso.jsx'
import VistaParticipanteCurso from '../../../components/VistaParticipanteCurso.jsx'
import { chipConteo, chipDuracion, chipModalidad, chipPalabra } from '../../../components/chips.js'
import ChatFicha from '../../../components/ChatFicha.jsx'
import { PREVIA_POR_DEFECTO, TIPOS_EVIDENCIA, TIPOS_FICHA } from '../../../components/Ficha.jsx'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillGris = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const pillSolicitud = 'inline-flex items-center gap-1.5 rounded-full bg-[#FDF0E4] px-3 py-1.5 text-[11px] font-semibold text-[#9A5B1E]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const primaryChico = 'inline-flex items-center gap-1.5 rounded-[10px] bg-[#581E4B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#71305F] disabled:opacity-60'
const ghostChico = 'inline-flex items-center gap-1.5 rounded-[10px] border border-[#D6CDD3] px-3 py-1.5 text-[12px] font-semibold text-[#581E4B] hover:bg-[#FCFAF2] disabled:opacity-60'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const avisoClass = 'rounded-[12px] border border-[#DCE7C4] bg-[#F3F7E8] px-4 py-3 text-[13px] text-[#4C5C1B]'
// Reorder rail: the position badge plus the ↑↓ arrows (one simple, predictable control).
const posicion = 'grid size-6 shrink-0 place-items-center rounded-full border border-[#D6CDD3] bg-[#FFFEFD] text-[11px] font-semibold text-[#766C72]'
const flechaReorden = 'grid size-6 shrink-0 place-items-center rounded-[8px] border border-[#D6CDD3] bg-[#FFFEFD] text-[#581E4B] transition hover:bg-[#F5EDF3] disabled:cursor-not-allowed disabled:opacity-40'

const VACIA_ACTIVIDAD = { titulo: '', instrucciones: '', tipo: 'Actividad', permite_archivo: true,
                          vista_previa: false, estado: 'Borrador', archivo: null }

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
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [editando, setEditando] = useState(false)
  const [formActividad, setFormActividad] = useState(null) // { ...VACIA_ACTIVIDAD, id_actividad al editar }
  const [guardandoActividad, setGuardandoActividad] = useState(false)
  const [respuestas, setRespuestas] = useState(null) // actividad seleccionada
  const [recursosDe, setRecursosDe] = useState(null) // id_actividad con el panel de recursos abierto
  const [chatDe, setChatDe] = useState(null) // id_actividad con el chat abierto (moderación)
  const [previa, setPrevia] = useState(false) // pantalla "así lo verán las pacientes"
  const [vistaParticipante, setVistaParticipante] = useState(false) // pantalla "así lo ve una inscrita"
  const [exportando, setExportando] = useState(false) // dossier de auditoría en curso
  const [guardandoOrden, setGuardandoOrden] = useState(false) // PUT activities/order en curso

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

  async function decidir(solicitud, accion) {
    setError('')
    setAviso('')
    try {
      const resultado = await decideRequest(token, tallerId, solicitud.id, accion)
      if (resultado.solicitud === 'Pendiente de pago') {
        setAviso(avisoReservaPago(solicitud.nombre, resultado))
      } else {
        setAviso(accion === 'aceptar'
        ? `${solicitud.nombre} ya está inscrita en la actividad.`
        : `Se rechazó la solicitud de ${solicitud.nombre}: podrá solicitar ingresar de nuevo más adelante.`)
      }
      await cargar()
    } catch (failure) {
      setError(failure.message)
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
    const admite = TIPOS_EVIDENCIA.includes(formActividad.tipo)
    const payload = {
      titulo: formActividad.titulo.trim(),
      instrucciones: (formActividad.instrucciones || '').trim() || null,
      tipo: formActividad.tipo,
      // The server enforces the same rule: only Actividad/Autoevaluación keep uploads.
      permite_archivo: admite && Boolean(formActividad.permite_archivo),
      vista_previa: Boolean(formActividad.vista_previa),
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
          // The ficha is already saved: say so and keep the rest usable.
          setError(`La ficha se guardó, pero el archivo no se pudo subir: ${subida.message}`)
          setFormActividad(null)
          await cargar()
          return
        }
        setAviso('Ficha guardada: su archivo de apoyo ya está en la carpeta de Drive.')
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

  // The specialist reorders the flow with the ↑↓ arrows; the full list goes in one shot.
  // Visual: the card moves instantly (optimistic update); backend: the order is saved and re-confirmed with cargar().
  async function guardarOrden(ids) {
    setError('')
    setAviso('')
    setGuardandoOrden(true)
    try {
      await reorderActivities(token, tallerId, ids)
      await cargar() // confirmar con el servidor, sin recarga manual
    } catch (failure) {
      setError(failure.message)
      await cargar() // restore the order the server actually has
    } finally {
      setGuardandoOrden(false)
    }
  }

  function moverActividad(id, destino) {
    const ids = (taller?.actividades || []).map(item => item.id_actividad)
    const desde = ids.indexOf(id)
    if (desde < 0 || destino < 0 || destino >= ids.length || destino === desde) return
    // Optimista: reordena ahora para que la ficha se mueva en el momento del clic.
    setTaller(previo => {
      if (!previo) return previo
      const actividades = [...(previo.actividades || [])]
      const idx = actividades.findIndex(item => item.id_actividad === id)
      if (idx < 0) return previo
      const [ficha] = actividades.splice(idx, 1)
      actividades.splice(destino, 0, ficha)
      return { ...previo, actividades }
    })
    const nuevos = [...ids]
    nuevos.splice(desde, 1)
    nuevos.splice(destino, 0, id)
    guardarOrden(nuevos)
  }

  // Closed courses are frozen; the specialist continues them through a duplicated edition.
  async function nuevaEdicion() {
    if (!window.confirm('¿Crear una nueva edición de este curso? Se copiarán sus fichas y recursos en un borrador nuevo.')) return
    setError('')
    setAviso('')
    try {
      const resultado = await duplicateWorkshop(token, tallerId)
      setAviso(`Se creó la nueva edición «${resultado.nombre}» con ${resultado.fichas} ficha${resultado.fichas === 1 ? '' : 's'} `
        + `y ${resultado.recursos} recurso${resultado.recursos === 1 ? '' : 's'} en borrador. La encontrarás en la lista de actividades.`)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    }
  }

  // Audit dossier: regenerate the course PDF inside its own Drive folder. Allowed in
  // every state (even a closed course) because it documents the content without editing it.
  async function exportarPDF() {
    setError('')
    setAviso('')
    setExportando(true)
    try {
      const resultado = await exportDossier(token, tallerId)
      const cuando = resultado.generada_en
        ? ` Última generación: ${new Date(resultado.generada_en).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}.`
        : ''
      setAviso(`Se generó el dossier del curso en su carpeta de Drive. ${cuando}`)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setExportando(false)
    }
  }

  async function eliminarActividad(actividad) {
    const seguro = window.confirm(`¿Eliminar la ficha «${actividad.titulo}»? Esta acción no se puede deshacer.`)
    if (!seguro) return
    setError('')
    setAviso('')
    try {
      await deleteActivity(token, actividad.id_actividad)
      if (recursosDe === actividad.id_actividad) setRecursosDe(null)
      if (chatDe === actividad.id_actividad) setChatDe(null)
      setAviso(`Se eliminó la ficha «${actividad.titulo}».`)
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
          <IconArrowLeft size={18} aria-hidden /> Volver a la actividad
        </button>
        <TallerForm token={token} taller={taller} onGuardado={() => { setEditando(false); cargar() }}
          onCancel={() => setEditando(false)} />
      </div>
    )
  }

  if (previa) {
    return (
      <VistaPreviaCurso token={token} tallerId={tallerId}
        nota="Las pacientes pueden ver las fichas activas que marques para la vista previa."
        onVolver={() => setPrevia(false)} />
    )
  }

  if (vistaParticipante && taller) {
    return (
      <VistaParticipanteCurso token={token} taller={taller} onVolver={() => setVistaParticipante(false)} />
    )
  }

  if (!taller) {
    return <p className="text-sm text-[#766C72]">{error || 'Cargando la actividad…'}</p>
  }

  const reservasPago = taller.reservas_pago || []
  const porAdjuntar = reservasPago.filter(reserva => !reserva.comprobante_pendiente)
  const ocupados = new Set([...(taller.participantes || []).map(item => item.id), ...reservasPago.map(item => item.id)])
  const lleno = ocupados.size >= taller.cupo_maximo
  const requierePago = taller.precio_centavos > 0
  const solicitudes = taller.solicitudes || []
  const cerrado = taller.estado === 'Cerrado' // frozen history: content becomes read-only
  const fichas = taller.actividades || []
  // La ficha que se está editando, con sus recursos actuales (para embeberlos en el editor).
  const fichaEditada = formActividad?.id_actividad
    ? (taller.actividades || []).find(item => item.id_actividad === formActividad.id_actividad)
    : null

  return (
    <div className="space-y-5">
      <button type="button" onClick={onVolver} className={actionLink}>
        <IconArrowLeft size={18} aria-hidden /> Volver a actividades
      </button>

      <section className={banner}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={eyebrow}>{taller.tipo_programa}</p>
          <span className="flex flex-wrap items-center gap-2">
            <span className={taller.estado === 'Publicado' ? pill : pillLavanda}>{taller.estado}</span>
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
            {Fecha(taller.fecha_inicio)}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
          </li>
          <li className={chipModalidad}>{taller.modalidad}</li>
          <li className={chipConteo}>{precioActividad(taller.precio_centavos)}</li>
          <li className={chipConteo}>
            {(taller.participantes || []).length}/{taller.cupo_maximo} participantes
          </li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-3">
          {!cerrado && (
            <button type="button" className={ghost} onClick={() => setEditando(true)}>
              <IconPencil size={16} aria-hidden /> Editar datos de la actividad
            </button>
          )}
          {cerrado && (
            <button type="button" className={ghost} onClick={nuevaEdicion}>
              <IconPlus size={16} aria-hidden /> Crear nueva edición
            </button>
          )}
          <button type="button" className={ghost} onClick={() => setPrevia(true)}>
            <IconEye size={16} aria-hidden /> Ver vista previa
          </button>
          <button type="button" className={ghost} onClick={() => setVistaParticipante(true)}>
            <IconUsersGroup size={16} aria-hidden /> Ver como participante
          </button>
          <button type="button" className={ghost} onClick={exportarPDF} disabled={exportando}>
            <IconFileText size={16} aria-hidden /> {exportando ? 'Generando PDF…' : 'Exportar a PDF'}
          </button>
        </div>
        {taller.dossier_generada_en && (
          <p className="mt-3 text-[12px] text-[#766C72]">
            Dossier de auditoría generado el{' '}
            {new Date(taller.dossier_generada_en).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}
            {taller.dossier && (
              <> · <a href={taller.dossier} target="_blank" rel="noreferrer" className="font-semibold text-[#581E4B] hover:underline">
                Abrir en Drive
              </a></>
            )}. Se actualiza solo cuando cambias fichas, recursos o participantes.
          </p>
        )}
        {cerrado && (
          <p className="mt-4 rounded-[12px] border border-[#DCE7C4] bg-[#F3F7E8] px-4 py-3 text-[13px] text-[#4C5C1B]">
            Curso cerrado: el historial de las participantes muestra este contenido tal como lo vivieron y no se puede
            editar. Crea una nueva edición para retomarlo con los pacientes nuevos.
          </p>
        )}
      </section>

      <CalendarioActividad sesiones={taller.calendario} hora={taller.hora_inicio} sede={taller.sede} enlace={taller.enlace} />

      {error && <p role="alert" className={errorClass}>{error}</p>}
      {aviso && <p role="status" className={avisoClass}>{aviso}</p>}

      {solicitudes.length > 0 && (
        <section className={card} aria-labelledby="solicitudes-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={eyebrow}>SOLICITUDES</p>
              <h3 id="solicitudes-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
                Quienes quieren entrar
              </h3>
            </div>
            <span className={pillSolicitud}>
              <IconUsersGroup size={14} aria-hidden /> {solicitudes.length} pendiente{solicitudes.length > 1 ? 's' : ''}
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
            {requierePago
              ? (taller.fecha_pago_inicio && taller.fecha_pago_fin
                ? `Al aprobar una solicitud, reservas un lugar y el pago queda pendiente. El periodo de pago configurado es del ${fechaPagoDia(taller.fecha_pago_inicio)} al ${fechaPagoDia(taller.fecha_pago_fin, { hora: '23:59' })} (${ZONA_ETIQUETA}). Para proteger el cupo, el plazo efectivo cierra al terminar el día previo a la primera sesión; si el cupo se libera el mismo día, el comprobante debe enviarse a más tardar 3 horas antes del inicio. Cada reserva conserva el plazo asignado al aprobarla.`
                : 'Al aprobar una solicitud, reservas un lugar y el pago queda pendiente. El plazo efectivo cierra al día previo al inicio o, si el cupo se libera el mismo día, hasta 3 horas antes de la primera sesión.')
              : 'Al aceptar una solicitud, se confirma la inscripción.'}
            {requierePago && taller.confirmacion_automatica && (
              ' Confirmación automática activada: al subir el comprobante la inscripción se acepta sola y el archivo queda en Pagos para tu revisión.'
            )}
          </p>
          <ul className="mt-4 divide-y divide-[#ECE4E7]">
            {solicitudes.map(solicitud => (
              <li key={solicitud.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#40373C]">{solicitud.nombre}</p>
                  <p className="truncate text-[12px] text-[#766C72]">{solicitud.correo}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={primaryChico} onClick={() => decidir(solicitud, 'aceptar')}
                    disabled={lleno}>
                    <IconCheck size={14} aria-hidden /> {requierePago ? 'Aprobar y reservar' : 'Aceptar'}
                  </button>
                  <button type="button" className={ghostChico} onClick={() => decidir(solicitud, 'rechazar')}>
                    Rechazar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {lleno && (
            <p className="mt-3 text-[12px] text-[#766C72]">
              Todos los lugares están confirmados o reservados.
            </p>
          )}
        </section>
      )}

      {(requierePago || reservasPago.length > 0) && (
        <PagosActividad token={token} tallerId={tallerId} reservas={reservasPago}
          onCambio={async avisoPago => { setAviso(avisoPago); await cargar() }} />
      )}

      {porAdjuntar.length > 0 && (
        <section className={card} aria-labelledby="reservas-pago-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="reservas-pago-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Pendientes de pago</h3>
            <span className={pillSolicitud}>{porAdjuntar.length} {porAdjuntar.length === 1 ? 'lugar reservado' : 'lugares reservados'}</span>
          </div>
          <ul className="mt-3 divide-y divide-[#ECE4E7]">
            {porAdjuntar.map(reserva => (
              <li key={reserva.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-[#40373C]">{reserva.nombre}</p>
                  <p className="break-words text-[#766C72]">{reserva.correo}</p>
                </div>
                <div className="text-[#766C72]">
                  <p>{precioActividad(reserva.precio_reservado_centavos)}</p>
                  {reserva.estado_pago === 'Requiere otro comprobante' && <p>Se pidió otro comprobante</p>}
                  <p>Enviar comprobante antes del <time dateTime={reserva.reserva_pago_hasta}>{fechaHoraPago(reserva.reserva_pago_hasta) || 'plazo indicado en la reserva'}</time> ({ZONA_ETIQUETA})</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card} aria-labelledby="participantes-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={eyebrow}>PARTICIPANTES</p>
            <h3 id="participantes-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
              Quiénes están inscritas
            </h3>
          </div>
          <span className={pillLavanda}><IconUsersGroup size={14} aria-hidden /> {taller.cupo_maximo} cupos</span>
        </div>

        <ul className="mt-4 divide-y divide-[#ECE4E7]">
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
            <li className="py-4 text-sm text-[#766C72]">
              Todavía no hay participantes aceptadas: cuando aceptes una solicitud aparecerá aquí.
            </li>
          )}
        </ul>
        {lleno && <p className="mt-3 text-[12px] text-[#766C72]">Todos los lugares están confirmados o reservados.</p>}
      </section>

      <section className={card} aria-labelledby="actividades-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={eyebrow}>FICHAS</p>
            <h3 id="actividades-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
              Contenido de la actividad
            </h3>
          </div>
          {!cerrado && (
            <button type="button" className={primary} onClick={() => setFormActividad(formActividad ? null : { ...VACIA_ACTIVIDAD })}>
              <IconPlus size={18} aria-hidden /> Crear ficha
            </button>
          )}
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
          Organiza el contenido con fichas: bienvenida, temas, recursos, prácticas y cierre. Nacen en borrador (solo tú
          las ves) y las habilitas conforme avanza el curso. Reordena el flujo con las flechas ↑↓ de cada ficha. Solo
          Actividad y Autoevaluación reciben evidencias; las fichas marcadas para vista previa las ve cualquiera antes
          de solicitar ingresar.
        </p>

        {formActividad && (
          <div className="mt-5 rounded-[16px] bg-[#FCFAF2] p-4">
            <form onSubmit={guardarActividad} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="actividad-titulo">Título</label>
              <input id="actividad-titulo" required minLength={3} maxLength={160} value={formActividad.titulo}
                onChange={event => setFormActividad(previo => ({ ...previo, titulo: event.target.value }))}
                className={input} placeholder="Ej. Reporte del plato del buen comer" />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="actividad-instrucciones">
                {TIPOS_EVIDENCIA.includes(formActividad.tipo) ? 'Instrucciones' : 'Texto de la ficha'}
              </label>
              <textarea id="actividad-instrucciones" rows={3} maxLength={5000} value={formActividad.instrucciones}
                onChange={event => setFormActividad(previo => ({ ...previo, instrucciones: event.target.value }))}
                className={input}
                placeholder={TIPOS_EVIDENCIA.includes(formActividad.tipo)
                  ? 'Qué esperas y cómo pueden enviarlo'
                  : 'Lo que quieres contar en esta ficha'} />
            </div>
            <div>
              <label className={label} htmlFor="actividad-tipo">Tipo de ficha</label>
              <select id="actividad-tipo" value={formActividad.tipo}
                onChange={event => {
                  const tipo = event.target.value
                  // Each type comes with its own sensible defaults for preview and uploads.
                  setFormActividad(previo => ({
                    ...previo,
                    tipo,
                    vista_previa: PREVIA_POR_DEFECTO.includes(tipo),
                    permite_archivo: TIPOS_EVIDENCIA.includes(tipo) ? previo.permite_archivo : false,
                  }))
                }}
                className={input}>
                {TIPOS_FICHA.map(item => <option key={item.tipo}>{item.tipo}</option>)}
              </select>
              <small className="mt-1.5 block text-[11px] leading-relaxed text-[#766C72]">
                {(TIPOS_FICHA.find(item => item.tipo === formActividad.tipo) || {}).resumen}
              </small>
            </div>
            <div className="grid content-end gap-2">
              <label className="flex items-start gap-2 rounded-[12px] bg-white px-3 py-2.5 text-[12px] text-[#40373C]">
                <input type="checkbox" checked={formActividad.vista_previa}
                  onChange={event => setFormActividad(previo => ({ ...previo, vista_previa: event.target.checked }))} />
                <span>Se ve en la vista previa</span>
              </label>
              {TIPOS_EVIDENCIA.includes(formActividad.tipo) ? (
                <label className="flex items-start gap-2 rounded-[12px] bg-white px-3 py-2.5 text-[12px] text-[#40373C]">
                  <input type="checkbox" checked={formActividad.permite_archivo}
                    onChange={event => setFormActividad(previo => ({ ...previo, permite_archivo: event.target.checked }))} />
                  <span>Admite archivo (imagen o PDF)</span>
                </label>
              ) : (
                <p className="rounded-[12px] bg-white px-3 py-2.5 text-[11px] leading-relaxed text-[#766C72]">
                  Esta ficha no recibe archivos: solo Actividad y Autoevaluación aceptan evidencias.
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="actividad-estado">Estado</label>
              <select id="actividad-estado" value={formActividad.estado}
                onChange={event => setFormActividad(previo => ({ ...previo, estado: event.target.value }))}
                className={input}>
                <option>Borrador</option><option>Activa</option><option>Deshabilitada</option>
              </select>
              <small className="mt-1.5 block text-[11px] text-[#766C72]">
                Solo las fichas activas aparecen a las participantes inscritas; deja el resto en borrador
                hasta que toque habilitarlas.
              </small>
            </div>
            <div className="sm:col-span-2 text-[11px] leading-relaxed text-[#766C72]">
              La vista previa muestra la ficha a quien aún no entra al curso: empieza activa para Bienvenida y
              Título, y puedes marcarla en cualquier otra.
            </div>
            {!formActividad.id_actividad && (
              <div className="sm:col-span-2">
                <SelectorArchivo
                  id="actividad-archivo-adjunto"
                  etiqueta="Archivo de apoyo (opcional)"
                  ayuda="Se sube a Google Drive junto con la actividad al guardar; después puedes agregar más desde «Recursos»."
                  archivo={formActividad.archivo || null}
                  onCambio={archivo => setFormActividad(previo => ({ ...previo, archivo }))}
                />
              </div>
            )}
            <div className="sm:col-span-2 flex flex-wrap gap-3 border-t border-[#ECE4E7] pt-3">
              <button type="submit" className={primary} disabled={guardandoActividad}>
                {guardandoActividad
                  ? (formActividad.archivo ? 'Guardando y subiendo…' : 'Guardando…')
                  : formActividad.id_actividad ? 'Guardar cambios' : 'Crear ficha'}
              </button>
              <button type="button" className={ghost} onClick={() => setFormActividad(null)}>Cancelar</button>
            </div>
            </form>
            {fichaEditada && (
              <RecursosActividad token={token} actividad={fichaEditada} onCambio={cargar} embebido />
            )}
          </div>
        )}

        <ul className="mt-5 divide-y divide-[#ECE4E7]">
          {(taller.actividades || []).map((actividad, indice) => (
            <li key={actividad.id_actividad} className="py-4">
              <div className="flex items-start gap-3">
                <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
                  <span className={posicion} aria-hidden>{indice + 1}</span>
                  {!cerrado && (
                    <>
                      <button type="button" className={flechaReorden} title="Mover la ficha una posición arriba"
                        aria-label={`Mover la ficha «${actividad.titulo}» una posición arriba`}
                        disabled={indice === 0 || guardandoOrden || guardandoActividad}
                        onClick={() => moverActividad(actividad.id_actividad, indice - 1)}>
                        <IconArrowUp size={14} aria-hidden />
                      </button>
                      <button type="button" className={flechaReorden} title="Mover la ficha una posición abajo"
                        aria-label={`Mover la ficha «${actividad.titulo}» una posición abajo`}
                        disabled={indice === fichas.length - 1 || guardandoOrden || guardandoActividad}
                        onClick={() => moverActividad(actividad.id_actividad, indice + 1)}>
                        <IconArrowDown size={14} aria-hidden />
                      </button>
                    </>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#40373C]">
                    <IconSchool size={15} aria-hidden className="text-[#617223]" />
                    {actividad.titulo}
                    <span className={pill}>{actividad.tipo}</span>
                    <span className={estadoClase(actividad.estado)}>{actividad.estado}</span>
                    {actividad.vista_previa && (
                      <span className={pillGris}><IconEye size={13} aria-hidden /> Vista previa</span>
                    )}
                    {!actividad.permite_archivo && TIPOS_EVIDENCIA.includes(actividad.tipo) && (
                      <span className={pillLavanda}>Sin archivo</span>
                    )}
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
                  {TIPOS_EVIDENCIA.includes(actividad.tipo) && (
                    <>
                      <span className="text-[12px] text-[#766C72]">{actividad.envios} evidencias</span>
                      <button type="button" className={actionLink} onClick={() => setRespuestas(actividad)}>
                        <IconFileText size={15} aria-hidden /> Ver respuestas
                      </button>
                    </>
                  )}
                  {actividad.tipo === 'Chat' && (
                    <button type="button" className={actionLink}
                      onClick={() => { setError(''); setChatDe(chatDe === actividad.id_actividad ? null : actividad.id_actividad) }}>
                      <IconMessageCircle size={15} aria-hidden />
                      {chatDe === actividad.id_actividad ? 'Cerrar chat' : 'Ver chat'}
                    </button>
                  )}
                  {!cerrado && (
                    <>
                      <button type="button" className={actionLink}
                        onClick={() => {
                          setError('')
                          setRecursosDe(null) // avoid two resource panels for the same ficha
                          setFormActividad({ ...actividad, archivo: null })
                        }}>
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
                    </>
                  )}
                </div>
                </div>
              </div>
              {!cerrado && recursosDe === actividad.id_actividad && (
                <RecursosActividad token={token} actividad={actividad}
                  onCambio={cargar} onCerrar={() => setRecursosDe(null)} />
              )}
              {chatDe === actividad.id_actividad && (
                <div className="mt-3 rounded-[16px] border border-[#E3D6E4] bg-[#FCFAF2] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A426E]">
                    Chat · {actividad.titulo}
                  </p>
                  <ChatFicha token={token} idActividad={actividad.id_actividad} moderar />
                </div>
              )}
            </li>
          ))}
          {!(taller.actividades || []).length && (
            <li className="py-4 text-sm text-[#766C72]">
              Sin fichas todavía. Crea la primera para que las participantes tengan dónde practicar.
            </li>
          )}
        </ul>
        {(taller.actividades || []).length > 0 && (
          <p className="mt-4 flex items-center gap-2 text-[12px] text-[#617223]">
            <IconCheck size={14} aria-hidden /> Las evidencias se guardan en Google Drive, una carpeta por ficha.
          </p>
        )}
      </section>
    </div>
  )
}
