import RescheduleRejectionNotice from '../../../components/RescheduleRejectionNotice.jsx'
import { useEffect, useRef, useState } from 'react'
import { IconCalendarEvent, IconClock, IconPlus, IconVideo, IconRefresh, IconChevronLeft, IconChevronRight, IconX } from '@tabler/icons-react'
import {
  acceptAppointment, conference, createAvailability, createChangeReagenda,
  decideAppointmentPayment, deleteAvailability, getAppointmentTariff, listAppointmentPayments, paymentReceiptUrl,
  createFranjaChange, createReagenda, decideReagenda, discardFranjaChange,
  getFranjaChange, getOffice, listAvailability, listCounterproposals,
  listFranjaChanges, listOwnSlots, listReagendas, rejectWithCounterproposal, saveOffice, saveAppointmentTariff,
} from '../../../services/agenda.js'
import {
  appointmentDate,
  canRequestReschedule, calendarDays, citasParaCalendario, dateKey, displayDeadline,
  isProfessionalAppointmentVisible, isProfessionalRequestVisible, parseDate,
  statusLabel, todayKey, latestRejectedReschedules, rescheduleRejectionMessage,
} from '../../paciente/agenda/agendaModel.js'
import AgendaActivitySessions, { useActivitySessions, useAgendaRefresh } from '../../../components/AgendaActivitySessions.jsx'
import { ZONA_ETIQUETA } from '../../../components/zonaHoraria.js'
import { zoneDayKey } from '../../paciente/inicio/inicioModel.js'
import DetalleDiaMovil, { usePanelDia } from '../../../components/DetalleDiaMovil.jsx'
import CalendarioRejilla, { CalendarioLeyenda, dotDisponibilidad, dotSesion } from '../../../components/CalendarioRejilla.jsx'
import { CounterproposalForm, SlotForm } from './AgendaForms.jsx'
import '../../paciente/agenda/agenda.css'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6 dark:border-white/10 dark:bg-[#2a2330]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223] dark:bg-[#354126] dark:text-[#d4e3a5]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E] dark:bg-[#422b40] dark:text-[#e6c6dd]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:opacity-60'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const secondary = 'inline-flex min-h-[42px] items-center justify-center rounded-[12px] border border-[#581E4B] bg-white px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#F5EDF3] disabled:opacity-60'
const workflowTime = (value, zone) => new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}),
}).format(new Date(value))
const appointmentDateLabel = (cita, zone) => {
  const date = new Intl.DateTimeFormat('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: zone,
  }).format(new Date(cita.inicio_utc))
  return date.charAt(0).toUpperCase() + date.slice(1)
}
const appointmentHour = (value, zone) => new Intl.DateTimeFormat('es-MX', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zone,
}).format(new Date(value))
const paymentLabels = {
  no_requerido: 'Sin pago requerido', pendiente: 'Pago pendiente', revision: 'En revisión',
  reemplazo: 'Requiere otro comprobante', confirmado: 'Pago confirmado',
  cancelado: 'Pago cancelado', transferido: 'Pago trasladado',
}
const money = cents => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format((cents || 0) / 100)
const weekdays = [
  { value: 1, short: 'Lun', label: 'lunes' },
  { value: 2, short: 'Mar', label: 'martes' },
  { value: 3, short: 'Mié', label: 'miércoles' },
  { value: 4, short: 'Jue', label: 'jueves' },
  { value: 5, short: 'Vie', label: 'viernes' },
  { value: 6, short: 'Sáb', label: 'sábado' },
  { value: 7, short: 'Dom', label: 'domingo' },
]

const availabilityDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' })
const availabilityTime = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' })
const availabilityReasons = {
  franja_solapada: 'Coincide con otro horario. Ajusta la hora de inicio o de fin.',
  contrapropuesta_manual_ocupada: 'Este horario está reservado para una propuesta de cita. Elige otro.',
  cambio_franja_pendiente: 'Hay un cambio pendiente en este horario. Revísalo en Mi disponibilidad.',
  modelo_anterior_requiere_revision: 'Esta fecha tiene disponibilidad registrada con el formato anterior. Revísala en Mi disponibilidad.',
  hora_inexistente: 'Esta hora no existe en la zona horaria de ese día. Elige otra hora.',
  hora_ambigua: 'Esta hora se repite por un cambio de horario. Elige otra hora.',
  cambio_horario: 'Este horario cruza un cambio de hora. Elige un intervalo distinto.',
  fecha_fuera_rango: 'La fecha está fuera del rango permitido. Elige otra fecha.',
}

function hasOverlappingHours(blocks) {
  const sorted = [...blocks].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
  return sorted.some((block, index) => index > 0 && block.hora_inicio < sorted[index - 1].hora_fin)
}

function AvailabilitySaveNotice({ result }) {
  if (!result) return null
  const { saved, rejected, outcomes, interrupted } = result
  const complete = !rejected && !interrupted
  const title = complete ? 'Disponibilidad guardada'
    : saved ? 'Disponibilidad guardada parcialmente'
      : interrupted ? 'Guardado pendiente de confirmar' : 'No se guardó la disponibilidad'
  const summary = saved === 1 ? 'Se guardó 1 horario.' : `Se guardaron ${saved} horarios.`
  return (
    <div role="status" className={`mt-4 rounded-2xl border p-4 text-sm ${complete
      ? 'border-[#D5DEC0] bg-[#FBFCF8] text-[#45551E]'
      : 'border-[#EBDBC0] bg-[#FFFAF0] text-[#634625]'}`}>
      <p className="font-semibold">{title}</p>
      {saved > 0 && <p className="mt-1">{summary}</p>}
      {outcomes.length > 0 && <>
        <ul className="mt-2 grid gap-2">
          {outcomes.map((item, index) => {
            const date = availabilityDate.format(parseDate(item.fecha))
            const start = availabilityTime.format(new Date(`2000-01-01T${item.hora_inicio}Z`))
            const end = availabilityTime.format(new Date(`2000-01-01T${item.hora_fin}Z`))
            return <li key={`${item.fecha}-${index}`}>
              <strong>{date}, de {start} a {end}</strong>{' '}
              {availabilityReasons[item.error] || 'Revisa este horario antes de volver a guardarlo.'}
            </li>
          })}
        </ul>
        <p className="mt-2">Vuelve a guardar solo los horarios que queden pendientes después de revisarlos.</p>
      </>}
      {interrupted && <p className="mt-2">No pudimos confirmar el resto. Consulta los horarios en Mi disponibilidad antes de volver a intentarlo.</p>}
    </div>
  )
}

function OpenMeet({ cita, token, className }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function open() {
    setError('')
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      setError('Permite las ventanas emergentes de Flor de higo y vuelve a pulsar Abrir Meet.')
      return
    }
    tab.opener = null
    setBusy(true)
    try {
      const result = await conference(token, cita.id_cita)
      const url = new URL(result.enlace)
      if (url.origin !== 'https://meet.google.com') throw new Error('El enlace de Google Meet no está disponible.')
      tab.location.replace(url.href)
    } catch (failure) {
      tab.close()
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <div>
    <button type="button" className={className} onClick={open} disabled={busy}>
      <IconVideo size={16} aria-hidden="true" />{busy ? 'Abriendo…' : 'Abrir Meet'}
    </button>
    {error && <p role="alert" className="mt-2 text-sm text-[#A02C41]">{error}</p>}
  </div>
}

function AppointmentDetails({ cita, token, zone, onClose, onRefresh, onReschedule, canReschedule, actionError, onOpenRecord, rejectedChange }) {
  const dialog = useRef(null)
  const [rescheduling, setRescheduling] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  return <dialog ref={dialog} className="agenda-dialog" aria-labelledby="professional-appointment-title"
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="agenda-dialog-heading">
      <h2 id="professional-appointment-title">Detalles de la cita</h2>
      <button type="button" className="agenda-icon-button" onClick={onClose} aria-label="Cerrar detalles"><IconX size={22} /></button>
    </div>
    <div className="grid gap-3 px-5 pb-5 text-sm">
      <h3 className="font-serif text-lg font-semibold">{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</h3>
      <p>{appointmentDateLabel(cita, zone)} · {appointmentHour(cita.inicio_utc, zone)} – {appointmentHour(cita.fin_utc, zone)}</p>
      <p>{cita.modalidad === 'virtual' ? 'En línea' : cita.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</p>
      <span className={estadoPill(cita.estado)}>{cita.meet_preparacion_fallida ? 'No se pudo preparar Meet' : statusLabel(cita.estado)}</span>
      <RescheduleRejectionNotice proposal={rejectedChange} original={cita} zone={zone} />
      <p className="border-t border-[#ECE4E7] pt-3">{paymentLabels[cita.estado_pago] || 'Pago sin información'}{cita.precio_centavos > 0 && ` · ${money(cita.precio_centavos)}`}</p>
      {cita.modalidad === 'presencial' && <p>{[cita.ubicacion, cita.direccion].filter(Boolean).join(' · ')}</p>}
      {cita.conferencia_lista && Date.parse(cita.fin_utc) > Date.now() && <OpenMeet cita={cita} token={token} className={primary} />}
      {cita.estado === 'preparando' && <div className="rounded-xl bg-[#F5EDF3] p-3">
        <p>{cita.meet_preparacion_demora
          ? 'El enlace está tardando más de lo habitual. Actualiza el estado. Si sigue pendiente, pide al administrador que revise la conexión con Google Calendar.'
          : 'Estamos preparando el enlace de Google Meet. Aparecerá aquí cuando esté listo.'}</p>
        <button type="button" className="mt-2 font-semibold underline" onClick={onRefresh}>Actualizar estado</button>
      </div>}
      {cita.meet_preparacion_fallida && <p className="rounded-xl bg-[#F9EDF1] p-3 text-[#A02C41]">
        La cita se canceló porque no se pudo preparar Meet. Revisa la conexión con Google Calendar y acuerda un nuevo horario con la paciente.
        {cita.estado_pago === 'confirmado' && ' El pago está registrado. Acuerda con la paciente cómo aplicarlo antes de solicitar otro.'}
      </p>}
      {onOpenRecord && cita.id_usuario_paciente && <button type="button" className={secondary} onClick={() => onOpenRecord(cita)}>Abrir expediente</button>}
      {notice && <p role="status">{notice}</p>}
      {actionError && <p role="alert" className="text-[#A02C41]">{actionError}</p>}
      {canReschedule && (rescheduling
        ? <SlotForm appointment={cita} token={token} zone={zone} allowManual onSubmit={async proposal => {
          const result = await onReschedule(cita, proposal)
          if (result) { setRescheduling(false); setNotice('Propuesta enviada. La cita original sigue vigente mientras se confirma el cambio.') }
          return result
        }} onClose={() => setRescheduling(false)} />
        : <button type="button" className={secondary} onClick={() => setRescheduling(true)}>Proponer nuevo horario</button>)}
    </div>
  </dialog>
}

function ReceiptPreview({ token, payment }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    let objectUrl = ''
    paymentReceiptUrl(token, payment.id_cita, payment.comprobante_version)
      .then(value => { objectUrl = value; if (active) setUrl(value) })
      .catch(failure => { if (active) setError(failure.message) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [payment.comprobante_version, payment.id_cita, token])
  if (error) return <p role="alert" className="text-sm text-[#A02C41]">{error}</p>
  if (!url) return <p role="status" className="text-sm text-[#766C72]">Cargando comprobante…</p>
  return <div className="grid gap-2">
    {payment.comprobante_mime?.startsWith('image/') && <img src={url} alt={`Comprobante ${payment.comprobante_nombre}`} className="max-h-72 w-full rounded-xl border border-[#ECE4E7] bg-white object-contain" />}
    <a href={url} download={payment.comprobante_nombre} className="text-sm font-semibold text-[#581E4B] underline">Descargar {payment.comprobante_nombre}</a>
  </div>
}

export function estadoPill(estado) {
  const pending = ['pendiente', 'pendiente_pago', 'preparando', 'vencida', 'fallida'].includes(estado)
  return `agenda-status${pending ? ' pending' : estado === 'cancelada' ? ' cancelled' : ''}`
}

export default function ProfessionalAgenda({ citas, token, zone, rol = '', loading, error, onRefresh, onOpenRecord, citaInicial = null }) {
  const dayPanel = usePanelDia()
  const citasCalendario = citasParaCalendario(citas, [], rol)
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [month, setMonth] = useState(() => { const value = parseDate(today); return new Date(value.getFullYear(), value.getMonth(), 1) })
  const [selectedDate, setSelectedDate] = useState(today)
  const [section, setSection] = useState('citas')
  const showingAppointments = section === 'citas'
  const [pendingView, setPendingView] = useState('')
  const [modalidadesSolicitud, setModalidadesSolicitud] = useState({})
  const availabilityTabRef = useRef(null)
  const defineTabRef = useRef(null)
  const officeInputRef = useRef(null)
  const tariffInputRef = useRef(null)
  const visibleDays = calendarDays(month.getFullYear(), month.getMonth())
  const range = { start: dateKey(visibleDays[0]), end: dateKey(visibleDays.at(-1)) }
  const activitySessions = useActivitySessions(token, range.start, range.end)
  useAgendaRefresh(onRefresh)
  const [slotCalendar, setSlotCalendar] = useState(null)
  const slotRange = `${range.start}:${range.end}:${zone}`
  const slotLoading = Boolean(zone) && slotCalendar?.range !== slotRange
  const slotError = !zone ? 'No se pudo identificar la zona horaria.' : slotLoading ? '' : slotCalendar?.error
  const [franjas, setFranjas] = useState([])
  const [franjasLoading, setFranjasLoading] = useState(true)
  const [franjasError, setFranjasError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [saveResult, setSaveResult] = useState(null)
  const [availabilityNotice, setAvailabilityNotice] = useState('')
  const [nuevo, setNuevo] = useState({ tipo: 'repeticion', fecha: today, fecha_fin: dateKey(new Date(Date.now() + 30 * 86400000)), dias_semana: [1],
    horarios_por_dia: { 1: [{ hora_inicio: '10:00', hora_fin: '12:00' }] },
    horarios_fecha: [{ hora_inicio: '10:00', hora_fin: '12:00' }],
  })
  const [office, setOffice] = useState({ ubicacion: '', direccion: '' })
  const [officeSaved, setOfficeSaved] = useState()
  const [officeReload, setOfficeReload] = useState(0)
  const [officeEditing, setOfficeEditing] = useState(true)
  const [officeLoading, setOfficeLoading] = useState(true)
  const [officeBusy, setOfficeBusy] = useState(false)
  const [officeError, setOfficeError] = useState('')
  const [officeNotice, setOfficeNotice] = useState('')
  const [counterproposals, setCounterproposals] = useState([])
  const [reagendas, setReagendas] = useState([])
  const [workflowError, setWorkflowError] = useState('')
  const [workflowLoading, setWorkflowLoading] = useState(true)
  const [workflowRefresh, setWorkflowRefresh] = useState(0)
  const [payments, setPayments] = useState([])
  const [tariff, setTariff] = useState('')
  const [tariffSaved, setTariffSaved] = useState()
  const [tariffReload, setTariffReload] = useState(0)
  const [tariffEditing, setTariffEditing] = useState(true)
  const [tariffLoading, setTariffLoading] = useState(true)
  const [tariffBusy, setTariffBusy] = useState(false)
  const [tariffError, setTariffError] = useState('')
  const [tariffNotice, setTariffNotice] = useState('')
  const [paymentReason, setPaymentReason] = useState({})
  const [actionBusy, setActionBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const [taskNotice, setTaskNotice] = useState('')
  const [managedTask, setManagedTask] = useState('')
  const [handledTasks, setHandledTasks] = useState(() => new Set())
  const [detailsId, setDetailsId] = useState(citaInicial)
  const [counterproposalId, setCounterproposalId] = useState(null)
  const [changeForm, setChangeForm] = useState(null)
  const [deleteCandidate, setDeleteCandidate] = useState(null)
  const [activeChange, setActiveChange] = useState(null)
  const changeDialogRef = useRef(null)
  const changeTriggerRef = useRef(null)
  const [changeLoading, setChangeLoading] = useState(false)
  const [changeProposalId, setChangeProposalId] = useState(null)

  useEffect(() => {
    if (!zone) return
    let active = true
    listOwnSlots(token, range.start, range.end, zone)
      .then(data => { if (active) setSlotCalendar({ range: slotRange, slots: data.horarios }) })
      .catch(failure => { if (active) setSlotCalendar({ range: slotRange, error: failure.message }) })
    return () => { active = false }
  }, [token, range.start, range.end, slotRange, zone, refresh, citas])

  useEffect(() => {
    const dialog = changeDialogRef.current
    if (!dialog) return
    if ((changeForm || deleteCandidate) && !dialog.open) dialog.showModal()
    else if (!changeForm && !deleteCandidate && dialog.open) dialog.close()
  }, [changeForm, deleteCandidate])

  useEffect(() => {
    const days = (new Date(range.end + 'T12:00:00Z') - new Date(range.start + 'T12:00:00Z')) / 86400000 + 1
    if (!range.start || !range.end || days < 1 || days > 366) {
      setFranjasError('Selecciona un período de consulta de 1 a 366 días.')
      setFranjasLoading(false)
      return
    }
    let active = true
    setFranjasLoading(true)
    setFranjasError('')
    listAvailability(token, range.start, range.end).then(data => { if (active) setFranjas(data) })
      .catch(failure => { if (active) setFranjasError(failure.message) })
      .finally(() => { if (active) setFranjasLoading(false) })
    return () => { active = false }
  }, [token, range.start, range.end, refresh])

  useEffect(() => {
    let active = true
    setOfficeLoading(true)
    setOfficeSaved(undefined)
    setOfficeError('')
    getOffice(token).then(data => {
      if (active) {
        const configured = data.consultorio
        setOffice(configured || { ubicacion: 'Consultorio', direccion: '' })
        setOfficeSaved(configured)
        setOfficeEditing(!configured)
      }
    }).catch(() => { if (active) setOfficeError('No pudimos consultar la dirección del consultorio.') })
      .finally(() => { if (active) setOfficeLoading(false) })
    return () => { active = false }
  }, [token, officeReload])

  useEffect(() => {
    let active = true
    setWorkflowLoading(true)
    setWorkflowError('')
    Promise.all([listCounterproposals(token), listReagendas(token), listAppointmentPayments(token)]).then(([proposals, changes, paymentList]) => {
      if (!active) return
      setCounterproposals(proposals.contrapropuestas)
      setReagendas(changes.reagendas)
      setPayments(paymentList.pagos)
    }).catch(failure => { if (active) setWorkflowError(failure.message) })
      .finally(() => { if (active) setWorkflowLoading(false) })
    return () => { active = false }
  }, [token, workflowRefresh])

  useEffect(() => {
    let active = true
    setTariffLoading(true)
    setTariffSaved(undefined)
    setTariffError('')
    getAppointmentTariff(token).then(data => {
      if (active) {
        const amount = data.precio_centavos == null ? '' : (data.precio_centavos / 100).toFixed(2)
        setTariff(amount)
        setTariffSaved(amount === '' ? null : amount)
        setTariffEditing(amount === '')
      }
    }).catch(() => { if (active) setTariffError('No pudimos consultar la tarifa de consulta.') })
      .finally(() => { if (active) setTariffLoading(false) })
    return () => { active = false }
  }, [token, tariffReload])

  const selectedDays = weekdays.filter(day => nuevo.dias_semana.includes(day.value))
  const renderTimeBlocks = (day, blocks) => <div className="grid gap-3">
    {blocks.map((block, index) => <div key={`${day ?? 'fecha'}-${index}`} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <label className="grid gap-1.5 text-xs font-semibold text-[#766C72]">Desde
        <input className={input} required type="time" value={block.hora_inicio}
          onChange={event => updateTimeBlock(day, index, 'hora_inicio', event.target.value)} />
      </label>
      <label className="grid gap-1.5 text-xs font-semibold text-[#766C72]">Hasta
        <input className={input} required type="time" value={block.hora_fin}
          onChange={event => updateTimeBlock(day, index, 'hora_fin', event.target.value)} />
      </label>
      {blocks.length > 1 && <button type="button" className="min-h-10 px-2 text-sm font-semibold text-[#7A426E] underline"
        aria-label={`Quitar horario ${index + 1}`} onClick={() => removeTimeBlock(day, index)}>Quitar</button>}
    </div>)}
    {blocks.length < 32 && <button type="button" className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm font-semibold text-[#581E4B] underline"
      onClick={() => addTimeBlock(day)}><IconPlus size={16} aria-hidden="true" />Añadir horario</button>}
  </div>

  function toggleDay(day) {
    setNuevo(previous => {
      const selected = previous.dias_semana.includes(day)
      return {
        ...previous,
        dias_semana: selected ? previous.dias_semana.filter(value => value !== day) : [...previous.dias_semana, day],
        horarios_por_dia: selected || previous.horarios_por_dia[day]
          ? previous.horarios_por_dia
          : { ...previous.horarios_por_dia, [day]: [{ hora_inicio: '10:00', hora_fin: '12:00' }] },
      }
    })
  }

  function updateTimeBlock(day, index, field, value) {
    setNuevo(previous => {
      const blocks = day === null ? previous.horarios_fecha : previous.horarios_por_dia[day]
      const updated = blocks.map((block, blockIndex) => blockIndex === index ? { ...block, [field]: value } : block)
      return day === null
        ? { ...previous, horarios_fecha: updated }
        : { ...previous, horarios_por_dia: { ...previous.horarios_por_dia, [day]: updated } }
    })
  }

  function addTimeBlock(day) {
    setNuevo(previous => {
      const blocks = day === null ? previous.horarios_fecha : previous.horarios_por_dia[day]
      if (blocks.length >= 32) return previous
      const updated = [...blocks, { hora_inicio: '', hora_fin: '' }]
      return day === null
        ? { ...previous, horarios_fecha: updated }
        : { ...previous, horarios_por_dia: { ...previous.horarios_por_dia, [day]: updated } }
    })
  }

  function removeTimeBlock(day, index) {
    setNuevo(previous => {
      const blocks = day === null ? previous.horarios_fecha : previous.horarios_por_dia[day]
      if (blocks.length <= 1) return previous
      const updated = blocks.filter((_, blockIndex) => blockIndex !== index)
      return day === null
        ? { ...previous, horarios_fecha: updated }
        : { ...previous, horarios_por_dia: { ...previous.horarios_por_dia, [day]: updated } }
    })
  }

  function selectDay(date) {
    const day = parseDate(date)
    setMonth(new Date(day.getFullYear(), day.getMonth(), 1))
    setSelectedDate(date)
  }

  function defineAvailabilityForDay() {
    const day = parseDate(selectedDate)
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 30)
    const weekday = day.getDay() || 7
    setNuevo(previous => ({
      ...previous, tipo: 'fecha', fecha: selectedDate, fecha_fin: dateKey(end),
      dias_semana: [weekday],
      horarios_por_dia: { [weekday]: [{ hora_inicio: '10:00', hora_fin: '12:00' }] },
      horarios_fecha: [{ hora_inicio: '10:00', hora_fin: '12:00' }],
    }))
    setSaveResult(null)
    setNotice('')
    setSection('definir')
    defineTabRef.current?.focus()
  }

  async function save(event) {
    event.preventDefault()
    setNotice('')
    setSaveResult(null)
    if (!zone) { setNotice('Configura una zona horaria IANA en el navegador.'); return }
    const repetitionLength = (new Date(nuevo.fecha_fin + 'T12:00:00Z') - new Date(nuevo.fecha + 'T12:00:00Z')) / 86400000 + 1
    const daysToCheck = nuevo.tipo === 'fecha'
      ? [{ label: 'la fecha seleccionada', blocks: nuevo.horarios_fecha }]
      : selectedDays.map(day => ({ label: `el ${day.label}`, blocks: nuevo.horarios_por_dia[day.value] || [] }))
    const blocksToCheck = daysToCheck.flatMap(day => day.blocks)
    if (!blocksToCheck.length || blocksToCheck.some(block => !block.hora_inicio || !block.hora_fin || block.hora_inicio >= block.hora_fin) ||
      (nuevo.tipo === 'repeticion' && (nuevo.fecha_fin < nuevo.fecha || repetitionLength > 366 || !selectedDays.length))) {
      setNotice('Revisa el intervalo, el período y los días seleccionados.')
      return
    }
    const conflict = daysToCheck.find(day => hasOverlappingHours(day.blocks))
    if (conflict) {
      setNotice(`Hay horarios que se cruzan para ${conflict.label}. Ajusta las horas o quita el horario repetido antes de guardar.`)
      return
    }
    setBusy(true)
    try {
      const groups = nuevo.tipo === 'fecha'
        ? [{ dias: [], blocks: nuevo.horarios_fecha }]
        : selectedDays.reduce((result, day) => {
          const blocks = nuevo.horarios_por_dia[day.value]
          const signature = JSON.stringify(blocks)
          const group = result.find(item => item.signature === signature)
          if (group) group.dias.push(day.value)
          else result.push({ signature, dias: [day.value], blocks })
          return result
        }, [])
      let completed = 0
      let saved = 0
      let rejected = 0
      let failed
      const results = []
      for (const group of groups) {
        try {
          const data = await createAvailability(token, {
            tipo: nuevo.tipo,
            ...(nuevo.tipo === 'fecha' ? { fecha: nuevo.fecha } : { fecha_inicio: nuevo.fecha, fecha_fin: nuevo.fecha_fin, dias_semana: group.dias }),
            zona_horaria: zone,
             franjas: group.blocks.map(block => ({ ...block, duracion_minutos: 60 })),
          })
          completed += 1
          saved += data.guardadas
          rejected += data.rechazadas
          results.push(...data.resultados.filter(item => item.error))
        } catch (failure) {
          failed = failure
          break
        }
      }
      if (completed) {
        setSaveResult({ saved, rejected, outcomes: results, interrupted: Boolean(failed) })
        setRefresh(value => value + 1)
        onRefresh()
      } else if (failed) setNotice('No pudimos confirmar el guardado. Consulta los horarios en Mi disponibilidad antes de volver a intentarlo.')
    } catch {
      setNotice('No pudimos confirmar el guardado. Consulta los horarios en Mi disponibilidad antes de volver a intentarlo.')
    }
    finally { setBusy(false) }
  }

  async function updateOffice(event) {
    event.preventDefault()
    if (!officeEditing || officeBusy || !office.direccion.trim()) return
    setOfficeBusy(true)
    setOfficeError('')
    setOfficeNotice('')
    try {
      const result = await saveOffice(token, { ...office, ubicacion: office.ubicacion || 'Consultorio', direccion: office.direccion.trim() })
      setOffice(result.consultorio)
      setOfficeSaved(result.consultorio)
      setOfficeEditing(false)
      setOfficeNotice('Dirección guardada. Las nuevas citas presenciales usarán este consultorio.')
      setRefresh(value => value + 1)
    } catch {
      setOfficeError('No pudimos confirmar que se guardó la dirección. Puedes volver a intentarlo.')
    } finally { setOfficeBusy(false) }
  }

  async function updateTariff(event) {
    event.preventDefault()
    if (!tariffEditing || tariffBusy || tariff === '') return
    setTariffBusy(true)
    setTariffError('')
    setTariffNotice('')
    try {
      const precio_centavos = Math.round(Number(tariff) * 100)
      const saved = await saveAppointmentTariff(token, precio_centavos)
      const amount = (saved.precio_centavos / 100).toFixed(2)
      setTariff(amount)
      setTariffSaved(amount)
      setTariffEditing(false)
      setTariffNotice('Tarifa guardada. Las solicitudes nuevas usarán este importe.')
      setRefresh(value => value + 1)
    } catch {
      setTariffError('No pudimos confirmar que se guardó la tarifa. Puedes volver a intentarlo.')
    } finally { setTariffBusy(false) }
  }

  async function refreshWorkflows() {
    setWorkflowRefresh(value => value + 1)
    setRefresh(value => value + 1)
    await onRefresh()
  }

  async function runAction(key, operation, successMessage, completedTaskKey = '') {
    setActionBusy(key)
    setActionError('')
    try {
      const result = await operation()
      const handledKey = completedTaskKey || (key.startsWith('aceptar-') || key.startsWith('contra-')
        ? `request-${key.slice(key.indexOf('-') + 1)}`
        : key.startsWith('pago-') ? `payment-${key.slice('pago-'.length)}`
          : key.startsWith('decision-') ? `reagenda-${key.slice('decision-'.length)}` : '')
      if (handledKey) {
        setHandledTasks(previous => new Set(previous).add(handledKey))
        setManagedTask('')
        if (successMessage) setTaskNotice(typeof successMessage === 'function' ? successMessage(result) : successMessage)
      }
      await refreshWorkflows()
      return result
    } catch (failure) {
      setActionError(failure.message)
      return null
    } finally { setActionBusy('') }
  }

  function requestedModality(cita) {
    return modalidadesSolicitud[cita.id_cita] ?? (['presencial', 'virtual'].includes(cita.modalidad) ? cita.modalidad : '')
  }

  function acceptRequest(cita) {
    return runAction(`aceptar-${cita.id_cita}`, () => acceptAppointment(token, cita.id_cita, requestedModality(cita)), result => result.estado === 'preparando'
      ? 'Solicitud aceptada. Estamos preparando el Meet; la cita aún no está confirmada.'
      : result.estado === 'pendiente_pago' ? `Solicitud aceptada. La paciente tiene 48 horas para pagar ${money(result.precio_centavos)}.`
      : 'Solicitud aceptada y cita confirmada.')
  }

  function resolvePayment(payment, accion) {
    const motivo = (paymentReason[payment.id_cita] || '').trim()
    const taskKey = `payment-${payment.id_cita}-${payment.comprobante_version}`
    return runAction(`pago-${payment.id_cita}`, () => decideAppointmentPayment(token, payment.id_cita, {
      accion, version: payment.comprobante_version, motivo: accion === 'pedir_otro' ? motivo : null,
    }), result => {
      if (accion !== 'confirmar') return 'Se pidió otro comprobante a la paciente.'
      return result.estado === 'preparando'
        ? 'Pago confirmado. Estamos preparando el enlace de Google Meet.'
        : 'Pago confirmado. La cita quedó confirmada.'
    }, taskKey)
      .then(result => { if (result && accion === 'pedir_otro') setPaymentReason(previous => ({ ...previous, [payment.id_cita]: '' })) })
  }

  function sendCounterproposal(cita, values) {
    return runAction(`contra-${cita.id_cita}`, () => rejectWithCounterproposal(token, cita.id_cita, values), 'La solicitud se rechazó y la alternativa quedó pendiente de respuesta.')
      .then(result => { if (result) setCounterproposalId(null) })
  }

  function askReschedule(cita, proposal) {
    const values = typeof proposal === 'string' ? { inicio_utc: proposal } : proposal
    return runAction(`reagenda-${cita.id_cita}`, () => createReagenda(token, cita.id_cita, values), result =>
      `Propuesta enviada. Espera respuesta hasta ${displayDeadline(result.solicitud_vence)}; la cita original se conserva.`)
  }

  function decideReschedule(item, decision) {
    return runAction(`decision-${item.id_reagenda}`, () => decideReagenda(token, item.id_reagenda, decision), result => result.estado === 'preparando'
      ? 'Cambio aceptado. El Meet nuevo está en preparación y la cita original sigue vigente.'
            : decision === 'aceptar' ? 'Cambio aceptado.' : (() => {
        const message = rescheduleRejectionMessage({ ...item, estado: 'rechazada' }, citas.find(cita => cita.id_cita === item.id_cita_original), zone)
        return [message.title, message.description, message.payment].filter(Boolean).join(' ')
      })())
  }

  async function openChange(franja, event) {
    changeTriggerRef.current = event.currentTarget
    setChangeLoading(true)
    setActionError('')
    try {
      if (franja.cambio_pendiente) {
        const history = await listFranjaChanges(token, franja.id_franja)
        const pending = history.cambios.find(item => ['pendiente', 'revision'].includes(item.estado))
        setActiveChange(pending ? await getFranjaChange(token, pending.id_cambio) : null)
      } else {
        setActiveChange(null)
        setChangeForm({ id_franja: franja.id_franja, fecha: franja.fecha, hora_inicio: franja.hora_inicio.slice(0, 5),
          hora_fin: franja.hora_fin.slice(0, 5), duracion_minutos: franja.duracion_minutos })
      }
    } catch (failure) { setActionError(failure.message) }
    finally { setChangeLoading(false) }
  }

  async function submitFranjaChange(event) {
    event.preventDefault()
    if (!changeForm || busy) return
    setBusy(true)
    setActionError('')
    try {
      const result = await createFranjaChange(token, changeForm.id_franja, {
        hora_inicio: changeForm.hora_inicio, hora_fin: changeForm.hora_fin,
        duracion_minutos: Number(changeForm.duracion_minutos),
      })
      setChangeForm(null)
      setAvailabilityNotice(result.estado === 'aplicado' ? 'Horario actualizado.' : 'Cambio propuesto. La franja queda bloqueada hasta resolver todas las citas afectadas.')
      if (result.estado === 'pendiente') {
        setActiveChange(await getFranjaChange(token, result.id_cambio))
      }
      await refreshWorkflows()
    } catch (failure) { setActionError(failure.message) }
    finally { setBusy(false) }
  }

  function askDeleteAvailability(franja, event) {
    changeTriggerRef.current = event.currentTarget
    setActionError('')
    setDeleteCandidate(franja)
  }

  async function confirmDeleteAvailability() {
    if (!deleteCandidate || busy) return
    setBusy(true)
    setActionError('')
    try {
      await deleteAvailability(token, deleteCandidate.id_franja)
      setDeleteCandidate(null)
      setAvailabilityNotice('Franja eliminada; ya no se ofrecerá para nuevas citas.')
      setRefresh(value => value + 1)
    } catch (failure) { setActionError(failure.message) }
    finally { setBusy(false) }
  }

  async function submitChangeProposal(idCita, start) {
    if (!activeChange) return
    const result = await runAction(`change-${idCita}`, () => createChangeReagenda(token, activeChange.id_cambio,
      { id_cita: idCita, inicio_utc: start }))
    if (result) {
      setAvailabilityNotice('Propuesta enviada a la otra parte.')
      setChangeProposalId(null)
      setActiveChange(await getFranjaChange(token, activeChange.id_cambio))
    }
  }

  async function discardChange() {
    if (!activeChange) return
    const result = await runAction(`discard-${activeChange.id_cambio}`, () => discardFranjaChange(token, activeChange.id_cambio))
    if (result) {
      setAvailabilityNotice('Cambio descartado. Las citas ya reagendadas no se revierten.')
      setActiveChange(null)
      setRefresh(value => value + 1)
    }
  }

  const agendaNow = Date.now()
  const visibleCitas = citas.filter(cita => isProfessionalAppointmentVisible(cita, agendaNow))
  const rejectedChanges = latestRejectedReschedules(reagendas).filter(item => {
    const original = citas.find(cita => cita.id_cita === item.id_cita_original)
    return (original?.estado ?? item.estado_cita_original) === 'confirmada'
      && Date.parse(original?.fin_utc ?? item.fin_cita_original) > agendaNow
  })
  const visibleReagendas = reagendas.filter(item => isProfessionalRequestVisible(item, agendaNow))
  const counterproposalIds = new Set(counterproposals.map(item => item.id_cita_propuesta))
  const rescheduleProposalIds = new Set(reagendas.map(item => item.id_cita_propuesta))
  const requests = visibleCitas.filter(cita => cita.estado === 'pendiente' && cita.solicitud_vence
    && !counterproposalIds.has(cita.id_cita) && !rescheduleProposalIds.has(cita.id_cita))
  const incomingReagendas = visibleReagendas.filter(item => item.solicitante === 'paciente')
  const requestTasks = requests.filter(item => !handledTasks.has(`request-${item.id_cita}`))
  const reagendaTasks = incomingReagendas.filter(item => item.estado === 'pendiente'
    && !handledTasks.has(`reagenda-${item.id_reagenda}`))
  const paymentTasks = payments.filter(item => item.estado_pago === 'revision' && item.comprobante_version > 0
    && item.pago_vence && new Date(item.pago_vence).getTime() > agendaNow
    && new Date(item.fecha_inicio).getTime() > agendaNow
    && !handledTasks.has(`payment-${item.id_cita}-${item.comprobante_version}`))
  const pendingTaskCount = requestTasks.length + reagendaTasks.length + paymentTasks.length
  const meetFailures = citas.filter(cita => cita.meet_preparacion_fallida && new Date(cita.fin_utc).getTime() > agendaNow)
  const details = citas.find(cita => cita.id_cita === detailsId)
  const hasPending = pendingTaskCount > 0 || meetFailures.length > 0 || workflowLoading || Boolean(workflowError)
  const appointmentsByDate = new Map()
  for (const cita of [...visibleCitas].reverse()) {
    const key = appointmentDate(cita)
    const day = appointmentsByDate.get(key) || []
    day.push(cita)
    appointmentsByDate.set(key, day)
  }
  const slotsByDate = new Map()
  for (const slot of slotLoading || slotError ? [] : slotCalendar?.slots || []) {
    const key = slot.inicio_local.slice(0, 10)
    const day = slotsByDate.get(key) || []
    day.push(slot)
    slotsByDate.set(key, day)
  }
  const dayPendingGroups = [
    ['solicitudes', requestTasks, 'Solicitudes por responder', 'solicitud_vence'],
    ['reagendas', reagendaTasks, 'Cambios de horario por responder', 'solicitud_vence'],
    ['comprobantes', paymentTasks, 'Comprobantes por revisar', 'pago_vence'],
  ].map(([id, items, label, deadline]) => ({ id, label, count: items.filter(item => zoneDayKey(item[deadline], zone) === selectedDate).length }))
    .filter(group => group.count > 0)
  const selectedDayAppointments = appointmentsByDate.get(selectedDate) || []
  const selectedSlots = slotsByDate.get(selectedDate) || []
  const savedDates = new Set((franjasLoading || franjasError ? [] : franjas).map(franja => franja.fecha))
  // Rejilla compartida con el Inicio. Citas muestra citas y sesiones; Mi
  // disponibilidad solo marca los días con franjas guardadas.
  const calendarIndex = new Map()
  for (const day of visibleDays) {
    const key = dateKey(day)
    const citasDelDia = citasCalendario.filter(cita => appointmentDate(cita) === key && cita.estado !== 'cancelada')
    const sesiones = activitySessions.byDate.get(key) || []
    const disponibilidad = !showingAppointments && savedDates.has(key) ? [true] : []
    if (citasDelDia.length || sesiones.length || disponibilidad.length) {
      calendarIndex.set(key, {
        citas: showingAppointments ? citasDelDia : [],
        sesiones: showingAppointments ? sesiones : [],
        disponibilidad,
      })
    }
  }
  const selectedFranjas = franjas.filter(franja => franja.fecha === selectedDate)
  const nextAppointment = [...visibleCitas].reverse().find(cita => Date.parse(cita.inicio_utc) > agendaNow)
  const pendingCategories = [
    ['solicitudes', requestTasks.length, 'solicitud nueva', 'solicitudes nuevas'],
    ['reagendas', reagendaTasks.length, 'reagenda pendiente', 'reagendas pendientes'],
    ['comprobantes', paymentTasks.length, 'comprobante por revisar', 'comprobantes por revisar'],
    ['meet', meetFailures.length, 'cita requiere atención', 'citas requieren atención'],
  ]

  return <div className="space-y-5">
    <div className="grid grid-cols-3 rounded-2xl bg-[#F5F1F3] p-1.5" role="group" aria-label="Secciones de Agenda y Citas">
      {[
        ['citas', 'Citas', IconCalendarEvent],
        ['disponibilidad', 'Mi disponibilidad', IconClock, availabilityTabRef],
        ['definir', 'Definir disponibilidad', IconPlus, defineTabRef],
      ].map(([id, label, Icon, ref]) => (
        <button key={id} ref={ref} type="button" aria-pressed={section === id} onClick={() => setSection(id)}
          className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-1 text-center text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7A426E] sm:gap-2 sm:px-4 sm:text-sm ${section === id ? 'bg-white text-[#581E4B] shadow-sm' : 'text-[#766C72] hover:text-[#581E4B]'}`}>
          <Icon size={18} className="hidden shrink-0 sm:block" aria-hidden="true" />{label}
        </button>
      ))}
    </div>
    {showingAppointments && loading && <p role="status">Cargando tus citas…</p>}
    {showingAppointments && error && <p role="alert" className="text-[#A02C41]">{error} <button type="button" className="underline" onClick={onRefresh}>Reintentar</button></p>}
    {(section === 'disponibilidad' || (showingAppointments && !loading && !error)) && <section
      aria-label={showingAppointments ? 'Citas de la especialista' : 'Mi disponibilidad'} className="space-y-5">
      {showingAppointments && <section className="rounded-[20px] border border-[#E5DCE2] bg-[#FBF8FA] px-4 py-2.5" aria-labelledby="pending-tasks-title">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p id="pending-tasks-title" tabIndex={-1} className="text-sm text-[#40373C]">{hasPending
            ? <strong className="font-serif text-lg text-[#581E4B]">Por revisar</strong>
            : <><strong>Estás al día.</strong> No hay solicitudes ni pagos por revisar.</>}</p>
          {pendingCategories.filter(([, count]) => count > 0).map(([id, count, singular, plural]) =>
            <button key={id} type="button" aria-expanded={pendingView === id}
              data-kind={id}
              className={`professional-pending-tag ${id === 'meet' ? 'bg-[#F9EDF1] text-[#A02C41]' : 'bg-[#F2E8F1] text-[#581E4B]'} rounded-full px-3 py-2 text-xs font-semibold hover:underline`}
              onClick={() => setPendingView(previous => previous === id ? '' : id)}>
              {count} {count === 1 ? singular : plural}
            </button>)}
          <button type="button" className="ml-auto inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-[#581E4B] underline"
            disabled={workflowLoading} onClick={refreshWorkflows}><IconRefresh size={15} aria-hidden="true" />Actualizar</button>
        </div>
        {workflowLoading && <p role="status" className="mt-4 text-sm text-[#766C72]">Consultando pendientes…</p>}
        {workflowError && <p role="alert" className="mt-4 rounded-xl bg-[#F9EDF1] p-3 text-sm text-[#A02C41]">{workflowError}</p>}
        {actionError && <p role="alert" className="mt-4 rounded-xl bg-[#F9EDF1] p-3 text-sm text-[#A02C41]">{actionError}</p>}
        {taskNotice && <p role="status" className="mt-4 rounded-xl bg-[#EEF2E4] p-3 text-sm text-[#53651C]">{taskNotice}</p>}
        {!workflowLoading && !workflowError && pendingView && pendingView !== 'meet' && pendingTaskCount > 0 && <div className="mt-4 max-h-[26rem] space-y-3 overflow-y-auto overscroll-contain pr-1" aria-label="Lista desplazable de pendientes">
          {pendingView === 'solicitudes' && requestTasks.map(cita => {
            const key = `request-${cita.id_cita}`
            const expanded = managedTask === key
            return <article key={key} className="rounded-2xl border border-[#E8DEE5] bg-white p-4 dark:border-white/10 dark:bg-[#302a35]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className={pillLavanda}>Solicitud</span>
                  <h4 className="mt-2 font-semibold text-[#40373C]">{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</h4>
                  <p className="mt-1 text-xs text-[#766C72]">{cita.inicio_local.slice(0, 10)} · {cita.inicio_local.slice(11, 16)} ({ZONA_ETIQUETA}) · {cita.modalidad === 'virtual' ? 'En línea' : cita.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</p>
                </div>
                <button type="button" className="min-h-10 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#581E4B] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7A426E]"
                  aria-expanded={expanded} aria-controls={`details-${key}`} onClick={() => { setManagedTask(expanded ? '' : key); setActionError('') }}>{expanded ? 'Cerrar' : 'Administrar'}</button>
              </div>
              {expanded && <div id={`details-${key}`} className="mt-4 border-t border-[#ECE4E7] pt-4">
                <p className="text-xs text-[#766C72]">Responde antes de {displayDeadline(cita.solicitud_vence)}.</p>
                {counterproposalId !== cita.id_cita && <>
                <label className="mt-3 block text-sm font-semibold text-[#581E4B]" htmlFor={`modalidad-solicitud-${cita.id_cita}`}>Modalidad al aceptar</label>
                <select id={`modalidad-solicitud-${cita.id_cita}`} className="mt-2 rounded-xl border p-3 text-sm"
                  value={requestedModality(cita)}
                  onChange={evento => setModalidadesSolicitud(previas => ({ ...previas, [cita.id_cita]: evento.target.value }))}>
                  <option value="">Selecciona la modalidad</option><option value="presencial">Presencial</option><option value="virtual">En línea</option>
                </select>
                <p className="mt-2 text-xs text-[#766C72]">{cita.modalidad === 'presencial' ? 'La paciente solicitó atención presencial.' : cita.modalidad === 'virtual' ? 'La paciente solicitó atención en línea.' : 'Esta solicitud anterior no tiene modalidad elegida.'} Puedes ajustarla antes de aceptar; la paciente verá la modalidad aceptada.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={primary} disabled={Boolean(actionBusy) || !requestedModality(cita)} onClick={() => acceptRequest(cita)}>
                    {actionBusy === `aceptar-${cita.id_cita}` ? 'Aceptando…' : 'Aceptar y avisar a la paciente'}
                  </button>
                  <button type="button" className={secondary} disabled={Boolean(actionBusy)} onClick={() => setCounterproposalId(cita.id_cita)}>Rechazar con propuesta</button>
                </div>
                </>}
                {counterproposalId === cita.id_cita && <div className="mt-4"><CounterproposalForm appointment={cita} token={token} zone={zone}
                  onSubmit={values => sendCounterproposal(cita, values)} onClose={() => setCounterproposalId(null)} /></div>}
              </div>}
            </article>
          })}
          {pendingView === 'reagendas' && reagendaTasks.map(item => {
            const key = `reagenda-${item.id_reagenda}`
            const expanded = managedTask === key
            const patient = citas.find(cita => cita.id_cita === item.id_cita_original)?.nombre_paciente || `Paciente de cita ${item.id_cita_original}`
            return <article key={key} className="rounded-2xl border border-[#E8DEE5] bg-white p-4 dark:border-white/10 dark:bg-[#302a35]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><span className={pillLavanda}>Solicitud</span><h4 className="mt-2 font-semibold text-[#40373C]">Reagenda solicitada por {patient}</h4>
                  <p className="mt-1 text-xs text-[#766C72]">Nuevo horario: {workflowTime(item.inicio_utc, zone)} · Cita {item.id_cita_original}</p></div>
                <button type="button" className="min-h-10 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#581E4B] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7A426E]"
                  aria-expanded={expanded} aria-controls={`details-${key}`} onClick={() => { setManagedTask(expanded ? '' : key); setActionError('') }}>{expanded ? 'Cerrar' : 'Administrar'}</button>
              </div>
              {expanded && <div id={`details-${key}`} className="mt-4 flex flex-wrap gap-2 border-t border-[#ECE4E7] pt-4">
                <button type="button" className={primary} disabled={Boolean(actionBusy)} onClick={() => decideReschedule(item, 'aceptar')}>Aceptar reagenda</button>
                <button type="button" className={secondary} disabled={Boolean(actionBusy)} onClick={() => decideReschedule(item, 'rechazar')}>Rechazar</button>
              </div>}
            </article>
          })}
          {pendingView === 'comprobantes' && paymentTasks.map(payment => {
            const key = `payment-${payment.id_cita}-${payment.comprobante_version}`
            const expanded = managedTask === key
            const patient = citas.find(cita => cita.id_paciente === payment.id_paciente)?.nombre_paciente
            return <article key={key} className="rounded-2xl border border-[#DDE5CA] bg-white p-4 dark:border-white/10 dark:bg-[#302a35]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><span className={pill}>Revisión de pago</span>
                  <h4 className="mt-2 font-semibold text-[#40373C]">{patient || `Paciente de cita ${payment.id_cita}`}</h4>
                  <p className="mt-1 text-xs text-[#766C72]">Cita {payment.id_cita} · {workflowTime(payment.fecha_inicio, zone)} · {payment.modalidad === 'virtual' ? 'En línea' : payment.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'} · {money(payment.precio_centavos)}</p>
                </div>
                <button type="button" className="min-h-10 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#581E4B] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7A426E]"
                  aria-expanded={expanded} aria-controls={`details-${key}`} onClick={() => { setManagedTask(expanded ? '' : key); setActionError('') }}>{expanded ? 'Cerrar' : 'Administrar'}</button>
              </div>
              {expanded && <div id={`details-${key}`} className="mt-4 grid gap-3 border-t border-[#ECE4E7] pt-4">
                <p className="text-xs text-[#766C72]">La reserva vence {displayDeadline(payment.pago_vence)}.</p>
                {payment.comprobante_motivo && <p className="text-sm text-[#766C72]">Motivo enviado: {payment.comprobante_motivo}</p>}
                <ReceiptPreview token={token} payment={payment} />
                <label className="grid gap-1.5 text-xs font-semibold text-[#766C72]">Motivo para pedir otro comprobante
                  <textarea className={input} rows={3} maxLength={500} value={paymentReason[payment.id_cita] || ''}
                    onChange={event => setPaymentReason(previous => ({ ...previous, [payment.id_cita]: event.target.value }))} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={primary} disabled={Boolean(actionBusy)} onClick={() => resolvePayment(payment, 'confirmar')}>Confirmar pago</button>
                  <button type="button" className={secondary} disabled={Boolean(actionBusy) || !(paymentReason[payment.id_cita] || '').trim()}
                    onClick={() => resolvePayment(payment, 'pedir_otro')}>Pedir otro comprobante</button>
                </div>
              </div>}
            </article>
          })}
        </div>}
        {pendingView === 'meet' && meetFailures.length > 0 && <ul className="mt-3 grid gap-2 text-sm text-[#A02C41]">
          {meetFailures.map(cita => <li key={cita.id_cita} className="flex flex-wrap items-center gap-3 rounded-xl bg-[#F9EDF1] p-3">
            <span>{cita.nombre_paciente || `Cita ${cita.id_cita}`} · {appointmentDateLabel(cita, zone)} · {appointmentHour(cita.inicio_utc, zone)}</span>
            <button type="button" className="font-semibold underline" onClick={() => { setActionError(''); setDetailsId(cita.id_cita) }}>Ver detalles</button>
          </li>)}
        </ul>}
      </section>}

      {showingAppointments && rejectedChanges.length > 0 && <section className={card} aria-labelledby="rejected-changes-title">
        <h2 id="rejected-changes-title" className="font-serif text-xl font-semibold text-[#581E4B]">Cambios de horario rechazados</h2>
        <p className="mt-1 text-sm text-[#766C72]">Estas citas conservan su horario original. Revisa sus detalles antes de proponer otra fecha.</p>
        {rejectedChanges.map(item => {
          const original = citas.find(cita => cita.id_cita === item.id_cita_original)
          return <article key={item.id_reagenda} className="mt-3 border-t border-[#ECE4E7] pt-2">
            <p className="font-semibold">{original?.nombre_paciente || `Cita ${item.id_cita_original}`}</p>
            <RescheduleRejectionNotice proposal={item} original={original} zone={zone} />
            {original && <button type="button" className={secondary} onClick={() => setDetailsId(original.id_cita)}>Ver cita original</button>}
          </article>
        })}
      </section>}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className={card + ' professional-agenda-calendar min-w-0 !p-3 sm:!p-5'} aria-label={showingAppointments ? 'Calendario de citas y actividades' : 'Calendario de disponibilidad'}>
          <div className="agenda-month-heading">
            <button type="button" className="agenda-icon-button" aria-label="Mes anterior"
              onClick={() => selectDay(dateKey(new Date(month.getFullYear(), month.getMonth() - 1, 1)))}><IconChevronLeft size={20} /></button>
            <h2 className="capitalize" aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(month)}</h2>
            <button type="button" className="agenda-icon-button" aria-label="Mes siguiente"
              onClick={() => selectDay(dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 1)))}><IconChevronRight size={20} /></button>
            <button type="button" className="agenda-today" onClick={() => selectDay(today)}>Hoy</button>
          </div>
          <CalendarioRejilla month={month} today={today} selected={selectedDate} onSelectDay={(key, event) => { selectDay(key); dayPanel.show(event.currentTarget) }}
            porDia={calendarIndex}
            citaDots={cita => cita.estado === 'pendiente' ? 'bg-lila-700' : 'bg-lila-200'}
            labelFor={({ date, counts: c }) => {
              const label = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' }).format(date)
              return showingAppointments
                ? `${label}, ${c.citas} ${c.citas === 1 ? 'cita' : 'citas'}${c.sesiones ? `, ${c.sesiones} sesiones de actividades` : ''}`
                : `${label}${c.disponibilidad ? ', con disponibilidad guardada' : ''}`
            }} />
          <CalendarioLeyenda legend={showingAppointments ? [
            { color: 'bg-lila-700', label: 'Cita por aceptar' },
            { color: 'bg-lila-200', label: 'Cita agendada' },
            { color: dotSesion, label: 'Actividades' },
          ] : [
            { color: dotDisponibilidad, label: 'Disponibilidad guardada' },
          ]} />
        </section>
        <DetalleDiaMovil panel={dayPanel} title={new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(selectedDate))} contextClassName="professional-dark-theme">
        <aside className={card + ' grid min-w-0 gap-4'} aria-label="Detalle del día seleccionado">
          <h2 className="day-sheet-inline-title font-serif text-2xl font-semibold capitalize text-[#581E4B]" aria-live="polite">
            {new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(selectedDate))}
          </h2>
          {showingAppointments ? <>
            <section aria-labelledby="professional-day-appointments">
              <h3 id="professional-day-appointments" className="mb-2 font-serif text-lg font-semibold text-[#581E4B]">Citas</h3>
              {selectedDayAppointments.length ? <ul className="grid gap-2">{selectedDayAppointments.map(cita =>
                <li key={cita.id_cita} className="rounded-2xl border border-[#ECE4E7] bg-[#FFFEFD] p-3 dark:border-white/10 dark:bg-[#302a35]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#40373C]">{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</p>
                      <p className="mt-1 text-sm text-[#766C72]">{appointmentHour(cita.inicio_utc, zone)} · {cita.modalidad === 'virtual' ? 'En línea' : cita.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</p>
                    </div>
                    <span className={estadoPill(cita.estado)}>{cita.meet_preparacion_demora ? 'Meet está tardando' : statusLabel(cita.estado)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {cita.conferencia_lista && new Date(cita.fin_utc).getTime() > agendaNow && <OpenMeet cita={cita} token={token} className={primary} />}
                    <button type="button" className="min-h-10 text-sm font-semibold text-[#581E4B] underline"
                      onClick={() => { dayPanel.hide(); setActionError(''); setDetailsId(cita.id_cita) }}>Ver detalles</button>
                  </div>
                </li>)}</ul> : <>
                <p className="text-sm text-[#766C72]">Sin citas para este día.</p>
                {nextAppointment && <button type="button" className="mt-1 min-h-9 text-sm font-semibold text-[#581E4B] underline"
                  onClick={() => selectDay(appointmentDate(nextAppointment))}>Ver siguiente cita</button>}
              </>}
            </section>
            {dayPendingGroups.length > 0 && <section aria-label="Pendientes del día" className="space-y-2">
              <h3 className="ui-heading font-semibold">Pendientes</h3>
              {dayPendingGroups.map(group => <button key={group.id} type="button" className={secondary + ' w-full justify-between gap-2'} onClick={() => {
                dayPanel.hide()
                setPendingView(group.id)
                requestAnimationFrame(() => {
                  const heading = document.getElementById('pending-tasks-title')
                  heading?.focus({ preventScroll: true })
                  heading?.scrollIntoView({ block: 'start' })
                })
              }}><span>{group.label}</span><strong>{group.count}</strong></button>)}
            </section>}
            <AgendaActivitySessions sessions={activitySessions.byDate.get(selectedDate) || []} error={activitySessions.error}
              nextSession={[...activitySessions.byDate.values()].flat().find(session => session.fecha > today)} onSelectDate={selectDay} />
            <button type="button" className={secondary + ' gap-2'} onClick={() => {
              setSection('disponibilidad')
              availabilityTabRef.current?.focus()
            }}><IconClock size={16} aria-hidden="true" />Ver disponibilidad de este día</button>
          </> : <>
            <section aria-labelledby="professional-day-slots">
              <h3 id="professional-day-slots" className="mb-2 font-serif text-lg font-semibold text-[#581E4B]">Horarios disponibles</h3>
              {slotLoading && <p role="status" className="text-sm text-[#766C72]">Consultando horarios…</p>}
              {slotError && <p role="alert" className="text-sm text-[#A02C41]">{slotError} <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Reintentar</button></p>}
              {!slotLoading && !slotError && (selectedSlots.length ? <ul className="grid gap-2">
                {selectedSlots.map(slot => <li key={slot.inicio_utc} className="flex items-center gap-2 rounded-xl border border-[#ECE4E7] px-3 py-2.5 text-sm text-[#40373C]">
                  <IconClock size={17} className="shrink-0 text-[#657921]" aria-hidden="true" />
                  {appointmentHour(slot.inicio_utc, zone)} – {appointmentHour(slot.fin_utc, zone)}
                </li>)}
              </ul> : <p className="text-sm text-[#766C72]">No hay horarios libres para este día.</p>)}
            </section>
            {activeChange && <section className="mt-5 rounded-[20px] border border-[#D5DEC0] bg-[#FBFCF8] p-4 sm:p-5" aria-labelledby="active-change-title">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 id="active-change-title" className="font-semibold text-[#40373C]">Cambio de horario · {statusLabel(activeChange.estado)}</h3>
                  <p className="mt-1 text-xs text-[#766C72]">La franja está bloqueada mientras se resuelven las citas afectadas.</p></div>
                <button type="button" className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-[#581E4B] underline" disabled={changeLoading}
                  onClick={async () => { setChangeLoading(true); try { setActiveChange(await getFranjaChange(token, activeChange.id_cambio)) } catch (failure) { setActionError(failure.message) } finally { setChangeLoading(false) } }}>
                  <IconRefresh size={15} aria-hidden="true" />Actualizar estado
                </button>
              </div>
              <ul className="mt-4 grid gap-3">{activeChange.citas_afectadas.map(item => {
                const cita = citas.find(value => value.id_cita === item.id_cita)
                const pending = activeChange.estado === 'pendiente' && !item.id_reagenda
                return <li key={item.id_cita} className="rounded-xl border border-[#ECE4E7] bg-white p-3 dark:border-white/10 dark:bg-[#302a35]">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-[#40373C]">{cita?.nombre_paciente || `Cita ${item.id_cita}`}</span>
                    <span className={estadoPill(item.estado_reagenda || (item.id_reagenda ? 'pendiente' : 'pendiente'))}>{item.estado_reagenda ? statusLabel(item.estado_reagenda) : item.id_reagenda ? 'Esperando respuesta' : 'Reagenda pendiente'}</span></div>
                  {pending && (changeProposalId === item.id_cita
                    ? <SlotForm appointment={{ id_cita: item.id_cita }} token={token} zone={zone} title="Proponer horario para esta cita"
                      onSubmit={start => submitChangeProposal(item.id_cita, start)} onClose={() => setChangeProposalId(null)} />
                    : <button type="button" className="mt-3 text-sm font-semibold text-[#581E4B] underline" onClick={() => setChangeProposalId(item.id_cita)}>Proponer reagenda</button>)}
                </li>
              })}</ul>
              {['pendiente', 'revision'].includes(activeChange.estado) && <button type="button" className="mt-4 text-sm font-semibold text-[#A02C41] underline" disabled={Boolean(actionBusy)} onClick={discardChange}>Descartar cambio</button>}
            </section>}

            <section className="mt-6 border-t border-[#ECE4E7] pt-4" aria-labelledby="saved-availability-title">
              <h3 id="saved-availability-title" className="font-serif text-lg font-semibold text-[#581E4B]">Franjas guardadas del día</h3>
              {franjasLoading && <p role="status" className="mt-2 text-sm">Consultando franjas…</p>}
              {franjasError && <p role="alert" className="mt-2 text-sm text-[#A02C41]">{franjasError}</p>}
              {!franjasLoading && !franjasError && (selectedFranjas.length ? <ul className="mt-3 grid gap-2">
                {selectedFranjas.map(franja => <li key={franja.id_franja} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ECE4E7] p-3">
                  <p className="text-sm font-semibold">{franja.hora_inicio.slice(0, 5)} – {franja.hora_fin.slice(0, 5)} · {franja.duracion_minutos} min</p>
                  <span className={franja.reservable ? pill : pillLavanda}>{franja.reservable ? 'Reservable' : 'No reservable'}</span>
                  {franja.cambio_pendiente && <span className={pillLavanda}>Cambio en curso</span>}
                  <button type="button" className="text-sm font-semibold text-[#581E4B] underline" disabled={changeLoading}
                    onClick={event => { dayPanel.hide(); openChange(franja, event) }}>{franja.cambio_pendiente ? 'Ver cambio' : 'Cambiar horario'}</button>
                  {!franja.cambio_pendiente && <button type="button" className="text-sm font-semibold text-[#A02C41] underline"
                    onClick={event => { dayPanel.hide(); askDeleteAvailability(franja, event) }}>Eliminar franja</button>}
                </li>)}
              </ul> : <p className="mt-2 text-sm text-[#766C72]">No hay franjas guardadas para este día.</p>)}
            </section>
            {availabilityNotice && <p role="status" className="text-sm text-[#53651C]">{availabilityNotice}</p>}
            {actionError && !changeForm && !deleteCandidate && <p role="alert" className="text-sm text-[#A02C41]">{actionError}</p>}
            <button type="button" className={secondary + ' gap-2'} onClick={() => { dayPanel.hide(); defineAvailabilityForDay() }}>
              <IconPlus size={16} aria-hidden="true" />Agregar horario para este día
            </button>
          </>}
        </aside>
        </DetalleDiaMovil>
      </div>
    </section>}

    {section === 'definir' && <section aria-labelledby="define-availability-title" className={card}>
      <h2 id="define-availability-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Definir disponibilidad</h2>
      <p className="mt-2 text-sm text-[#766C72]">Configura tu tarifa y consultorio, y agrega horarios por fecha o semana.</p>
      <section className="mt-6 grid gap-6 rounded-[20px] border border-[#ECE4E7] bg-white p-4 sm:grid-cols-2 sm:p-5 dark:border-white/10 dark:bg-[#2a2330]" aria-label="Tarifa y consultorio">
        <div className="min-w-0" aria-labelledby="appointment-tariff-title">
          <h3 id="appointment-tariff-title" className="font-semibold text-[#40373C]">Tarifa única de consulta</h3>
          {tariffLoading && <p role="status" className="mt-3 text-sm text-[#766C72]">Consultando tarifa…</p>}
          {!tariffLoading && tariffSaved !== undefined && <form onSubmit={updateTariff} className="mt-4 grid gap-3">
            <input ref={tariffInputRef} aria-label="Precio de consulta en pesos mexicanos" className={`${input} read-only:bg-[#F4F1F2] read-only:text-[#766C72]`} type="number" inputMode="decimal" min="0" max="999999.99" step="0.01" required value={tariff} readOnly={!tariffEditing || tariffBusy}
              onChange={event => setTariff(event.target.value)} />
            <div className="flex flex-wrap gap-2">
              {tariffEditing ? <>
                <button type="submit" className={primary} disabled={tariffBusy || tariff === ''}>{tariffBusy ? 'Guardando…' : tariffSaved !== null ? 'Guardar precio' : 'Guardar tarifa'}</button>
                {tariffSaved !== null && <button type="button" className={secondary} disabled={tariffBusy} onClick={() => { setTariff(tariffSaved); setTariffEditing(false); setTariffError(''); setTariffNotice('') }}>Cancelar</button>}
              </> : <button type="button" className={secondary} onClick={event => { event.preventDefault(); setTariffEditing(true); setTariffNotice(''); setTariffError(''); tariffInputRef.current?.focus() }}>Cambiar precio</button>}
            </div>
          </form>}
          {tariffNotice && <p role="status" className="mt-2 text-sm text-[#53651C]">{tariffNotice}</p>}
          {tariffError && <p role="alert" className="mt-2 text-sm text-[#A02C41]">{tariffError}
            {tariffSaved === undefined && <button type="button" className="ml-2 underline" onClick={() => setTariffReload(value => value + 1)}>Reintentar</button>}
          </p>}
        </div>

        <form onSubmit={updateOffice} className="grid min-w-0 content-start gap-3 border-t border-[#ECE4E7] pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0" aria-label="Configurar consultorio">
          <h3 className="font-semibold text-[#40373C]">Consultorio</h3>
          {officeLoading && <p role="status" className="text-sm text-[#766C72]">Consultando consultorio…</p>}
          {!officeLoading && officeSaved !== undefined && <>
            <input ref={officeInputRef} aria-label="Dirección del consultorio" className={`${input} read-only:bg-[#F4F1F2] read-only:text-[#766C72]`} required maxLength={500} value={office.direccion} readOnly={!officeEditing || officeBusy}
              onChange={event => setOffice(previous => ({ ...previous, direccion: event.target.value }))} />
            <div className="flex flex-wrap items-center gap-4">
              {officeEditing ? <>
                <button type="submit" className={primary} disabled={officeBusy || !office.direccion.trim()}>{officeBusy ? 'Guardando…' : officeSaved ? 'Guardar dirección' : 'Guardar consultorio'}</button>
                {officeSaved && <button type="button" className={secondary} disabled={officeBusy} onClick={() => { setOffice(officeSaved); setOfficeEditing(false); setOfficeError(''); setOfficeNotice('') }}>Cancelar</button>}
              </> : <button type="button" className={secondary} onClick={event => { event.preventDefault(); setOfficeEditing(true); setOfficeNotice(''); setOfficeError(''); officeInputRef.current?.focus() }}>Cambiar dirección</button>}
              {officeNotice && <p role="status" className="text-sm text-[#53651C]">{officeNotice}</p>}
            </div>
          </>}
          {officeError && <p role="alert" className="text-sm text-[#A02C41]">{officeError}
            {officeSaved === undefined && <button type="button" className="ml-2 underline" onClick={() => setOfficeReload(value => value + 1)}>Reintentar</button>}
          </p>}
        </form>
      </section>

      <form onSubmit={save} className="mt-6 grid gap-6 rounded-[22px] bg-[#FCFAF2] p-4 sm:p-6" aria-label="Agregar disponibilidad">
        <div>
          <p className="text-sm font-semibold text-[#40373C]">¿Con qué frecuencia?</p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Frecuencia de disponibilidad">
            {[['repeticion', 'Cada semana'], ['fecha', 'Una fecha']].map(([value, label]) =>
              <button key={value} type="button" aria-pressed={nuevo.tipo === value}
                onClick={() => setNuevo(previous => ({ ...previous, tipo: value }))}
                className={`min-h-10 rounded-full border px-4 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A426E] ${
                  nuevo.tipo === value ? 'border-[#581E4B] bg-[#581E4B] text-white' : 'border-[#D6CDD3] bg-white text-[#40373C] hover:border-[#7A426E]'
                }`}>{label}</button>)}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {nuevo.tipo === 'fecha' ?
            <label className="grid gap-1.5 text-xs font-semibold text-[#766C72]">Fecha disponible
              <input className={input} type="date" required value={nuevo.fecha}
                onChange={event => setNuevo(previous => ({ ...previous, fecha: event.target.value }))} />
            </label> :
            <>
              <label className="grid gap-1.5 text-xs font-semibold text-[#766C72]">Repetir desde
                <input className={input} type="date" required value={nuevo.fecha}
                  onChange={event => setNuevo(previous => ({ ...previous, fecha: event.target.value }))} />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#766C72]">Hasta
                <input className={input} type="date" required value={nuevo.fecha_fin}
                  onChange={event => setNuevo(previous => ({ ...previous, fecha_fin: event.target.value }))} />
              </label>
            </>}
        </div>

        {nuevo.tipo === 'repeticion' && <fieldset>
          <legend className="text-sm font-semibold text-[#40373C]">Días disponibles</legend>
          <p className="mt-1 text-xs leading-5 text-[#766C72]">Elige los días y después ajusta sus horarios.</p>
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
            {weekdays.map(day => {
              const selected = nuevo.dias_semana.includes(day.value)
              return <button key={day.value} type="button" aria-pressed={selected}
                aria-label={`${selected ? 'Quitar' : 'Incluir'} ${day.label}`} title={day.label}
                onClick={() => toggleDay(day.value)}
                className={`relative flex min-h-[66px] flex-col items-center justify-center gap-1 rounded-[14px] border px-2 py-2 text-center transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A426E] ${selected ? 'border-[#AAB98A] bg-[#EEF3E5] text-[#53651C]' : 'border-[#E5DDE1] bg-white text-[#766C72] hover:border-[#B99BAF] hover:bg-[#FCF8FB]'}`}>
                <span className="text-sm font-semibold capitalize">{day.short}</span>
                <span className="text-[10px]">{selected ? 'Incluido' : 'Añadir'}</span>
                {selected && <span aria-hidden="true" className="absolute right-1.5 top-1.5 grid size-4 place-items-center rounded-full bg-[#617223] text-[10px] text-white">✓</span>}
              </button>
            })}
          </div>
          {selectedDays.length > 0 && <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {selectedDays.map(day => <section key={day.value} className="min-w-0 rounded-[16px] border border-[#D5DEC0] bg-white p-3 sm:p-4" aria-label={`Horarios del ${day.label}`}>
              <h3 className="mb-3 border-b border-[#ECE4E7] pb-2 text-sm font-semibold capitalize text-[#581E4B]">{day.label}</h3>
              {renderTimeBlocks(day.value, nuevo.horarios_por_dia[day.value])}
            </section>)}
          </div>}
          {!selectedDays.length && <p role="status" className="mt-3 text-sm text-[#A02C41]">Activa al menos un día para guardar.</p>}
        </fieldset>}

        {nuevo.tipo === 'fecha' && <fieldset>
          <legend className="text-sm font-semibold text-[#40373C]">Horarios para esta fecha</legend>
          <p className="mt-1 text-xs text-[#766C72]">Añade los intervalos en que puedes atender.</p>
          <div className="mt-3">{renderTimeBlocks(null, nuevo.horarios_fecha)}</div>
        </fieldset>}

        <p className="rounded-xl bg-white px-4 py-3 text-xs leading-5 text-[#766C72]">
          Las franjas indican cuándo estás disponible. La modalidad se elige al revisar la solicitud; para ofrecer atención presencial, guarda el consultorio arriba.
        </p>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-[#E8E0E2] pt-4 sm:flex-row sm:items-center">
          <p className="max-w-xl text-xs leading-5 text-[#766C72]">
            {nuevo.tipo === 'repeticion'
              ? 'Cada horario se guardará en fechas concretas del período elegido; no es una repetición indefinida.'
              : 'La disponibilidad se guardará únicamente para esta fecha.'}
            {' '}Las horas corresponden a tu zona local.
          </p>
          <button type="submit" className={primary} disabled={busy || !zone || (nuevo.tipo === 'repeticion' && !nuevo.dias_semana.length)}>
            <IconPlus size={18} aria-hidden="true" />{busy ? 'Guardando…' : 'Guardar disponibilidad'}
          </button>
        </div>
      </form>

      {notice && <p role="status" className="mt-4 text-sm text-[#581E4B]">{notice}</p>}
      <AvailabilitySaveNotice result={saveResult} />
    </section>}

    {details && <AppointmentDetails key={details.id_cita} cita={details} token={token} zone={zone}
      onClose={() => setDetailsId(null)} onRefresh={() => onRefresh(true)} onReschedule={askReschedule} actionError={actionError} onOpenRecord={onOpenRecord} rejectedChange={rejectedChanges.find(item => item.id_cita_original === details.id_cita)}
      canReschedule={canRequestReschedule(details, 'especialista') && !reagendas.some(item =>
        item.id_cita_original === details.id_cita && ['pendiente', 'preparando'].includes(item.estado))} />}
    <dialog ref={changeDialogRef} className="agenda-dialog" aria-labelledby="availability-change-title" onCancel={() => { setChangeForm(null); setDeleteCandidate(null); setActionError('') }}
      onClose={() => { if (changeTriggerRef.current?.isConnected) changeTriggerRef.current.focus() }}>
      {deleteCandidate && <>
        <div className="agenda-dialog-heading">
          <h2 id="availability-change-title">Eliminar franja</h2>
          <button type="button" className="agenda-icon-button" aria-label="Cerrar" onClick={() => { setDeleteCandidate(null); setActionError('') }}>×</button>
        </div>
        <p className="mb-3 text-sm leading-6 text-[#766C72]">
          ¿Eliminar la disponibilidad del {new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(parseDate(deleteCandidate.fecha))}, de {deleteCandidate.hora_inicio.slice(0, 5)} a {deleteCandidate.hora_fin.slice(0, 5)}?
        </p>
        <p className="mb-5 text-xs leading-5 text-[#766C72]">Solo se puede eliminar si no tiene citas agendadas. No se cancelará ninguna cita.</p>
        {actionError && <p role="alert" className="mb-3 rounded-xl bg-[#F9EDF1] p-3 text-sm text-[#A02C41]">{actionError}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="rounded-full bg-[#A02C41] px-5 py-3 text-sm font-semibold text-white hover:bg-[#862337] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A426E]" autoFocus disabled={busy} onClick={confirmDeleteAvailability}>{busy ? 'Eliminando…' : 'Sí, eliminar franja'}</button>
          <button type="button" className={secondary} disabled={busy} onClick={() => { setDeleteCandidate(null); setActionError('') }}>Conservar franja</button>
        </div>
      </>}
      {changeForm && <>
        <div className="agenda-dialog-heading">
          <h2 id="availability-change-title">Cambiar disponibilidad</h2>
          <button type="button" className="agenda-icon-button" aria-label="Cerrar" onClick={() => setChangeForm(null)}>×</button>
        </div>
        <p className="mb-5 text-sm text-[#766C72]">Nuevo horario para el {new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(parseDate(changeForm.fecha))}.</p>
        <form className="grid gap-3" onSubmit={submitFranjaChange}>
          <label className="grid gap-1 text-xs font-semibold text-[#766C72]">Desde
            <input autoFocus className={input} type="time" required value={changeForm.hora_inicio} onChange={event => setChangeForm(previous => ({ ...previous, hora_inicio: event.target.value }))} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#766C72]">Hasta
            <input className={input} type="time" required value={changeForm.hora_fin} onChange={event => setChangeForm(previous => ({ ...previous, hora_fin: event.target.value }))} />
          </label>
          <p className="text-xs leading-5 text-[#766C72]">Se conserva la duración actual de las citas. Si hay citas afectadas, la franja quedará bloqueada hasta resolverlas.</p>
          {actionError && <p role="alert" className="rounded-xl bg-[#F9EDF1] p-3 text-sm text-[#A02C41]">{actionError}</p>}
          <div className="mt-3 flex flex-wrap gap-3"><button type="submit" className={primary} disabled={busy}>{busy ? 'Enviando…' : 'Proponer cambio'}</button>
            <button type="button" className={secondary} onClick={() => setChangeForm(null)}>Cancelar</button></div>
        </form>
      </>}
    </dialog>
  </div>
}
