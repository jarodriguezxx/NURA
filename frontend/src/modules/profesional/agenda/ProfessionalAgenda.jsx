import { useEffect, useRef, useState } from 'react'
import { IconCalendarEvent, IconClock, IconPlus, IconVideo, IconMapPin, IconRefresh, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import {
  acceptAppointment, createAvailability, createChangeReagenda,
  decideAppointmentPayment, deleteAvailability, getAppointmentTariff, listAppointmentPayments, paymentReceiptUrl,
  createFranjaChange, createReagenda, decideReagenda, discardFranjaChange,
  getFranjaChange, getOffice, listAvailability, listCounterproposals,
  listFranjaChanges, listReagendas, rejectWithCounterproposal, saveOffice, saveAppointmentTariff,
} from '../../../services/agenda.js'
import {
  appointmentDate, appointmentEnd, appointmentTime,
  canRequestReschedule, calendarDays, dateKey, displayDeadline, isProfessionalAppointmentVisible,
  isProfessionalRequestVisible, parseDate,
  statusLabel, todayKey,
} from '../../paciente/agenda/agendaModel.js'
import { CounterproposalForm, SlotForm } from './AgendaForms.jsx'
import '../../paciente/agenda/agenda.css'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:opacity-60'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const secondary = 'inline-flex min-h-[42px] items-center justify-center rounded-[12px] border border-[#581E4B] bg-white px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#F5EDF3] disabled:opacity-60'
const workflowTime = (value, zone) => new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}),
}).format(new Date(value))
const money = cents => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format((cents || 0) / 100)
const tariffFailureMessage = failure => failure.status === 404
  ? 'La API de agenda que responde no incluye la ruta de tarifas (404). Reinicia el servicio de agenda actualizado y confirma que VITE_AGENDA_URL apunte a esa instancia.'
  : failure.status === 503
    ? 'Agenda no pudo acceder a la tarifa. Verifica la conexión a schedule_db y que la migración 019 esté aplicada.'
    : failure.message
const weekdays = [
  { value: 1, short: 'Lun', label: 'lunes' },
  { value: 2, short: 'Mar', label: 'martes' },
  { value: 3, short: 'Mié', label: 'miércoles' },
  { value: 4, short: 'Jue', label: 'jueves' },
  { value: 5, short: 'Vie', label: 'viernes' },
  { value: 6, short: 'Sáb', label: 'sábado' },
  { value: 7, short: 'Dom', label: 'domingo' },
]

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
  if (estado === 'confirmada') return pill
  if (estado === 'cancelada') return 'inline-flex items-center gap-1.5 rounded-full bg-[#F9EDF1] px-3 py-1.5 text-[11px] font-semibold text-[#A02C41]'
  return pillLavanda
}

export default function ProfessionalAgenda({ citas, token, zone, loading, error, onRefresh }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [month, setMonth] = useState(() => { const value = parseDate(today); return new Date(value.getFullYear(), value.getMonth(), 1) })
  const [selectedDate, setSelectedDate] = useState(today)
  const [availabilityTab, setAvailabilityTab] = useState('citas')
  const visibleDays = calendarDays(month.getFullYear(), month.getMonth())
  const [appointmentMonth, setAppointmentMonth] = useState(() => { const value = parseDate(today); return new Date(value.getFullYear(), value.getMonth(), 1) })
  const [appointmentSelectedDate, setAppointmentSelectedDate] = useState(today)
  const appointmentDays = calendarDays(appointmentMonth.getFullYear(), appointmentMonth.getMonth())
  const [range, setRange] = useState(() => ({ start: dateKey(visibleDays[0]), end: dateKey(visibleDays.at(-1)) }))
  const [franjas, setFranjas] = useState([])
  const [franjasLoading, setFranjasLoading] = useState(true)
  const [franjasError, setFranjasError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [outcomes, setOutcomes] = useState([])
  const [nuevo, setNuevo] = useState({ tipo: 'repeticion', fecha: today, fecha_fin: dateKey(new Date(Date.now() + 30 * 86400000)), dias_semana: [1],
    horarios_por_dia: { 1: [{ hora_inicio: '10:00', hora_fin: '12:00' }] },
    horarios_fecha: [{ hora_inicio: '10:00', hora_fin: '12:00' }],
  })
  const [office, setOffice] = useState({ ubicacion: '', direccion: '' })
  const [officeSaved, setOfficeSaved] = useState(null)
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
  const [tariffSaved, setTariffSaved] = useState(null)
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
  const [rescheduleId, setRescheduleId] = useState(null)
  const [counterproposalId, setCounterproposalId] = useState(null)
  const [changeForm, setChangeForm] = useState(null)
  const [deleteCandidate, setDeleteCandidate] = useState(null)
  const [activeChange, setActiveChange] = useState(null)
  const changeDialogRef = useRef(null)
  const changeTriggerRef = useRef(null)
  const [changeLoading, setChangeLoading] = useState(false)
  const [changeProposalId, setChangeProposalId] = useState(null)

  useEffect(() => {
    const days = calendarDays(month.getFullYear(), month.getMonth())
    setRange({ start: dateKey(days[0]), end: dateKey(days.at(-1)) })
  }, [month])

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
    getOffice(token).then(data => {
      if (active) {
        const configured = data.consultorio
        setOffice(configured || { ubicacion: 'Consultorio', direccion: '' })
        setOfficeSaved(configured)
        setOfficeEditing(!configured)
      }
    }).catch(failure => { if (active) setOfficeError(failure.message) })
      .finally(() => { if (active) setOfficeLoading(false) })
    return () => { active = false }
  }, [token])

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
    setTariffError('')
    getAppointmentTariff(token).then(data => {
      if (active) {
        const amount = data.precio_centavos == null ? '' : (data.precio_centavos / 100).toFixed(2)
        setTariff(amount)
        setTariffSaved(amount === '' ? null : amount)
        setTariffEditing(amount === '')
      }
    }).catch(failure => { if (active) setTariffError(tariffFailureMessage(failure)) })
      .finally(() => { if (active) setTariffLoading(false) })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!citas.some(cita => cita.estado === 'preparando')) return
    const timer = setInterval(onRefresh, 20000)
    return () => clearInterval(timer)
  }, [citas, onRefresh])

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
      const updated = [...blocks, { hora_inicio: '10:00', hora_fin: '12:00' }]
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

  async function save(event) {
    event.preventDefault()
    setNotice('')
    setOutcomes([])
    if (!zone) { setNotice('Configura una zona horaria IANA en el navegador.'); return }
    const repetitionLength = (new Date(nuevo.fecha_fin + 'T12:00:00Z') - new Date(nuevo.fecha + 'T12:00:00Z')) / 86400000 + 1
    const blocksToCheck = nuevo.tipo === 'fecha'
      ? nuevo.horarios_fecha
      : selectedDays.flatMap(day => nuevo.horarios_por_dia[day.value] || [])
    if (!blocksToCheck.length || blocksToCheck.some(block => block.hora_inicio >= block.hora_fin) ||
      (nuevo.tipo === 'repeticion' && (nuevo.fecha_fin < nuevo.fecha || repetitionLength > 366 || !selectedDays.length))) {
      setNotice('Revisa el intervalo, el período y los días seleccionados.')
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
        const summary = `${saved} franjas guardadas; ${rejected} rechazadas.`
        setNotice(failed
          ? `${summary} No se pudo confirmar el siguiente grupo (${failed.message}). Consulta las franjas guardadas antes de reintentar.`
          : summary)
        setOutcomes(results)
        setRefresh(value => value + 1)
        onRefresh()
      } else if (failed) setNotice(failed.message)
    } catch (failure) { setNotice(failure.message) }
    finally { setBusy(false) }
  }

  async function updateOffice(event) {
    event.preventDefault()
    setOfficeBusy(true)
    setOfficeError('')
    setOfficeNotice('')
    try {
      const result = await saveOffice(token, { ...office, ubicacion: office.ubicacion || 'Consultorio', direccion: office.direccion.trim() })
      setOffice(result.consultorio)
      setOfficeSaved(result.consultorio)
      setOfficeEditing(false)
      setOfficeNotice('Dirección guardada. Las nuevas citas presenciales usarán este consultorio.')
    } catch (failure) { setOfficeError(failure.message) }
    finally { setOfficeBusy(false) }
  }

  async function updateTariff(event) {
    event.preventDefault()
    if (tariffBusy || tariff === '') return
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
    } catch (failure) { setTariffError(tariffFailureMessage(failure)) }
    finally { setTariffBusy(false) }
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
      if (successMessage) setNotice(typeof successMessage === 'function' ? successMessage(result) : successMessage)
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

  function acceptRequest(cita) {
    return runAction(`aceptar-${cita.id_cita}`, () => acceptAppointment(token, cita.id_cita), result => result.estado === 'preparando'
      ? 'Solicitud aceptada. Estamos preparando el Meet; la cita aún no está confirmada.'
      : result.estado === 'pendiente_pago' ? `Solicitud aceptada. La paciente tiene 48 horas para pagar ${money(result.precio_centavos)}.`
      : 'Solicitud aceptada y cita confirmada.')
  }

  function resolvePayment(payment, accion) {
    const motivo = (paymentReason[payment.id_cita] || '').trim()
    const taskKey = `payment-${payment.id_cita}-${payment.comprobante_version}`
    return runAction(`pago-${payment.id_cita}`, () => decideAppointmentPayment(token, payment.id_cita, {
      accion, version: payment.comprobante_version, motivo: accion === 'pedir_otro' ? motivo : null,
    }), accion === 'confirmar' ? 'Pago confirmado. La cita se actualizará según su modalidad.' : 'Se pidió otro comprobante a la paciente.', taskKey)
      .then(result => { if (result && accion === 'pedir_otro') setPaymentReason(previous => ({ ...previous, [payment.id_cita]: '' })) })
  }

  function sendCounterproposal(cita, values) {
    return runAction(`contra-${cita.id_cita}`, () => rejectWithCounterproposal(token, cita.id_cita, values), 'La solicitud se rechazó y la alternativa quedó pendiente de respuesta.')
      .then(result => { if (result) setCounterproposalId(null) })
  }

  function askReschedule(cita, start) {
    return runAction(`reagenda-${cita.id_cita}`, () => createReagenda(token, cita.id_cita, { inicio_utc: start }), result =>
      `Propuesta enviada. Espera respuesta hasta ${displayDeadline(result.solicitud_vence)}; la cita original se conserva.`)
      .then(result => { if (result) setRescheduleId(null) })
  }

  function decideReschedule(item, decision) {
    return runAction(`decision-${item.id_reagenda}`, () => decideReagenda(token, item.id_reagenda, decision), result => result.estado === 'preparando'
      ? 'Cambio aceptado. El Meet nuevo está en preparación y la cita original sigue vigente.'
      : decision === 'aceptar' ? 'Cambio aceptado.' : 'Cambio rechazado; la cita original se conserva.')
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
      setNotice(result.estado === 'aplicado' ? 'Horario actualizado.' : 'Cambio propuesto. La franja queda bloqueada hasta resolver todas las citas afectadas.')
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
      setNotice('Franja eliminada; ya no se ofrecerá para nuevas citas.')
      setRefresh(value => value + 1)
    } catch (failure) { setActionError(failure.message) }
    finally { setBusy(false) }
  }

  async function submitChangeProposal(idCita, start) {
    if (!activeChange) return
    const result = await runAction(`change-${idCita}`, () => createChangeReagenda(token, activeChange.id_cambio,
      { id_cita: idCita, inicio_utc: start }), 'Propuesta enviada a la otra parte.')
    if (result) {
      setChangeProposalId(null)
      setActiveChange(await getFranjaChange(token, activeChange.id_cambio))
    }
  }

  async function discardChange() {
    if (!activeChange) return
    const result = await runAction(`discard-${activeChange.id_cambio}`, () => discardFranjaChange(token, activeChange.id_cambio), 'Cambio descartado. Las citas ya reagendadas no se revierten.')
    if (result) { setActiveChange(null); setRefresh(value => value + 1) }
  }

  const agendaNow = Date.now()
  const visibleCitas = citas.filter(cita => isProfessionalAppointmentVisible(cita, agendaNow))
  const visibleReagendas = reagendas.filter(item => isProfessionalRequestVisible(item, agendaNow))
  const counterproposalIds = new Set(counterproposals.map(item => item.id_cita_propuesta))
  const rescheduleProposalIds = new Set(reagendas.map(item => item.id_cita_propuesta))
  const requests = visibleCitas.filter(cita => cita.estado === 'pendiente' && cita.solicitud_vence
    && !counterproposalIds.has(cita.id_cita) && !rescheduleProposalIds.has(cita.id_cita))
  const incomingReagendas = visibleReagendas.filter(item => item.solicitante === 'paciente')
  const upcomingAppointments = visibleCitas.filter(cita => !['pendiente', 'pendiente_pago'].includes(cita.estado)
    && new Date(cita.inicio_utc).getTime() > agendaNow)
  const requestTasks = requests.filter(item => !handledTasks.has(`request-${item.id_cita}`))
  const reagendaTasks = incomingReagendas.filter(item => item.estado === 'pendiente'
    && !handledTasks.has(`reagenda-${item.id_reagenda}`))
  const paymentTasks = payments.filter(item => item.estado_pago === 'revision' && item.comprobante_version > 0
    && item.pago_vence && new Date(item.pago_vence).getTime() > agendaNow
    && new Date(item.fecha_inicio).getTime() > agendaNow
    && !handledTasks.has(`payment-${item.id_cita}-${item.comprobante_version}`))
  const pendingTaskCount = requestTasks.length + reagendaTasks.length + paymentTasks.length
  const selectedDayAppointments = visibleCitas.filter(cita => appointmentDate(cita) === appointmentSelectedDate)

  return <div className="space-y-5">
    {loading && <p role="status">Cargando tus citas…</p>}
    {error && <p role="alert" className="text-[#A02C41]">{error} <button className="underline" onClick={onRefresh}>Reintentar</button></p>}
    <div className="grid grid-cols-3 rounded-2xl bg-[#F5F1F3] p-1.5" role="group" aria-label="Secciones de Agenda y Citas">
      {[['citas', 'Citas', <IconCalendarEvent size={18} aria-hidden="true" />], ['disponibilidad', 'Mi Disponibilidad', <IconClock size={18} aria-hidden="true" />], ['definir', 'Definir Disponibilidad', <IconPlus size={18} aria-hidden="true" />]].map(([id, label, icon]) =>
        <button key={id} type="button" aria-pressed={availabilityTab === id} onClick={() => setAvailabilityTab(id)}
          className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-center text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A426E] sm:gap-2 sm:px-4 sm:text-sm ${availabilityTab === id ? 'bg-white text-[#581E4B] shadow-sm' : 'text-[#766C72] hover:text-[#581E4B]'}`}>
          {icon}<span>{label}</span></button>)}
    </div>
    {!loading && !error && <section aria-labelledby="appointments-title" className={availabilityTab === 'citas' ? 'flex flex-col' : ''}>
      {availabilityTab === 'citas' && <>
      <h3 id="appointments-title" className="sr-only">Mis citas</h3>
      <p className="text-xs text-[#766C72] mb-4">Se muestran hasta 100 citas más recientes; puede haber anteriores. No es un expediente clínico.</p>
      <section className="order-0 mb-6 rounded-[24px] border border-[#E5DCE2] bg-[#FBF8FA] p-4 sm:p-5" aria-labelledby="pending-tasks-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 id="pending-tasks-title" className="font-serif text-xl font-semibold text-[#581E4B]">Pendientes por administrar</h3>
            <p className="mt-1 text-xs text-[#766C72]">Solicitudes que requieren decisión y comprobantes por revisar.</p></div>
          <div className="flex items-center gap-3">
            <span className={pendingTaskCount ? pillLavanda : pill}>{pendingTaskCount} {pendingTaskCount === 1 ? 'pendiente' : 'pendientes'}</span>
            <button type="button" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#581E4B] underline" disabled={workflowLoading}
              onClick={() => setWorkflowRefresh(value => value + 1)}><IconRefresh size={16} aria-hidden="true" />Actualizar</button>
          </div>
        </div>
        {workflowLoading && <p role="status" className="mt-4 text-sm text-[#766C72]">Consultando pendientes…</p>}
        {workflowError && <p role="alert" className="mt-4 rounded-xl bg-[#F9EDF1] p-3 text-sm text-[#A02C41]">{workflowError}</p>}
        {actionError && <p role="alert" className="mt-4 rounded-xl bg-[#F9EDF1] p-3 text-sm text-[#A02C41]">{actionError}</p>}
        {taskNotice && <p role="status" className="mt-4 rounded-xl bg-[#EEF2E4] p-3 text-sm text-[#53651C]">{taskNotice}</p>}
        {!workflowLoading && !workflowError && <div className="mt-4 max-h-[26rem] space-y-3 overflow-y-auto overscroll-contain pr-1" aria-label="Lista desplazable de pendientes">
          {requestTasks.map(cita => {
            const key = `request-${cita.id_cita}`
            const expanded = managedTask === key
            return <article key={key} className="rounded-2xl border border-[#E8DEE5] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className={pillLavanda}>Solicitud</span>
                  <h4 className="mt-2 font-semibold text-[#40373C]">{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</h4>
                  <p className="mt-1 text-xs text-[#766C72]">{cita.inicio_local.slice(0, 10)} · {cita.inicio_local.slice(11, 16)} ({zone}) · {cita.modalidad === 'virtual' ? 'En línea' : 'Presencial'}</p>
                </div>
                <button type="button" className="min-h-10 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#581E4B] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7A426E]"
                  aria-expanded={expanded} aria-controls={`details-${key}`} onClick={() => { setManagedTask(expanded ? '' : key); setActionError('') }}>{expanded ? 'Cerrar' : 'Administrar'}</button>
              </div>
              {expanded && <div id={`details-${key}`} className="mt-4 border-t border-[#ECE4E7] pt-4">
                <p className="text-xs text-[#766C72]">Responde antes de {displayDeadline(cita.solicitud_vence)}.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={primary} disabled={Boolean(actionBusy)} onClick={() => acceptRequest(cita)}>
                    {actionBusy === `aceptar-${cita.id_cita}` ? 'Aceptando…' : cita.modalidad === 'virtual' ? 'Aceptar y preparar Meet' : 'Aceptar solicitud'}
                  </button>
                  {counterproposalId !== cita.id_cita && <button type="button" className={secondary} disabled={Boolean(actionBusy)} onClick={() => setCounterproposalId(cita.id_cita)}>Rechazar con propuesta</button>}
                </div>
                {counterproposalId === cita.id_cita && <div className="mt-4"><CounterproposalForm appointment={cita} token={token} zone={zone}
                  onSubmit={values => sendCounterproposal(cita, values)} onClose={() => setCounterproposalId(null)} /></div>}
              </div>}
            </article>
          })}
          {reagendaTasks.map(item => {
            const key = `reagenda-${item.id_reagenda}`
            const expanded = managedTask === key
            const patient = citas.find(cita => cita.id_cita === item.id_cita_original)?.nombre_paciente || `Paciente de cita ${item.id_cita_original}`
            return <article key={key} className="rounded-2xl border border-[#E8DEE5] bg-white p-4">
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
          {paymentTasks.map(payment => {
            const key = `payment-${payment.id_cita}-${payment.comprobante_version}`
            const expanded = managedTask === key
            const patient = citas.find(cita => cita.id_paciente === payment.id_paciente)?.nombre_paciente
            return <article key={key} className="rounded-2xl border border-[#DDE5CA] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><span className={pill}>Revisión de pago</span>
                  <h4 className="mt-2 font-semibold text-[#40373C]">{patient || `Paciente de cita ${payment.id_cita}`}</h4>
                  <p className="mt-1 text-xs text-[#766C72]">Cita {payment.id_cita} · {workflowTime(payment.fecha_inicio, zone)} · {payment.modalidad === 'virtual' ? 'En línea' : 'Presencial'} · {money(payment.precio_centavos)}</p>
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
          {!pendingTaskCount && <p className="rounded-xl bg-white p-4 text-sm text-[#766C72]">No tienes solicitudes ni pagos por revisar.</p>}
        </div>}
      </section>
      <div className="patient-agenda order-2 mt-5"><div className="agenda-columns">
        <section className="agenda-card agenda-calendar" aria-label="Calendario de citas">
          <div className="agenda-month-heading">
            <button type="button" className="agenda-icon-button" aria-label="Mes anterior" onClick={() => setAppointmentMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1))}><IconChevronLeft size={20} /></button>
            <h2 aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(appointmentMonth)} {appointmentMonth.getFullYear()}</h2>
            <button type="button" className="agenda-icon-button" aria-label="Mes siguiente" onClick={() => setAppointmentMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1))}><IconChevronRight size={20} /></button>
            <button type="button" className="agenda-today" onClick={() => { const parsed = parseDate(today); setAppointmentMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1)); setAppointmentSelectedDate(today) }}>Hoy</button>
          </div>
          <div className="agenda-weekdays" aria-hidden="true">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="agenda-grid">{appointmentDays.map(day => {
            const key = dateKey(day)
            const events = visibleCitas.filter(cita => appointmentDate(cita) === key)
            return <button key={key} type="button" aria-pressed={appointmentSelectedDate === key}
              aria-label={`${new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(day)}, ${events.length} ${events.length === 1 ? 'cita' : 'citas'}`}
              className={`agenda-day ${day.getMonth() !== appointmentMonth.getMonth() ? 'other-month' : ''} ${appointmentSelectedDate === key ? 'selected-day' : ''}`}
              onClick={() => setAppointmentSelectedDate(key)}>
              <span className={`agenda-day-number ${key === today ? 'is-today' : ''}`}>{day.getDate()}</span>
              {events.slice(0, 2).map(cita => <span className="agenda-event nutricion" key={cita.id_cita} title={cita.nombre_paciente || 'Cita'}><span className="agenda-dot" /><span>{appointmentTime(cita)} · {cita.nombre_paciente || 'Paciente'}</span></span>)}
              {events.length > 2 && <span className="agenda-more">+{events.length - 2} citas</span>}
            </button>
          })}</div>
          <div className="agenda-legend"><span><i className="agenda-dot nutricion" /> Citas</span></div>
        </section>
        <aside className="agenda-sidebar" aria-label="Citas de la fecha seleccionada"><section className="agenda-card agenda-selected-date" aria-live="polite">
          <h2 className="agenda-date-label">{new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(appointmentSelectedDate))}</h2>
          <p className="agenda-day-summary">{selectedDayAppointments.length ? `${selectedDayAppointments.length} citas en esta fecha` : 'No tienes citas en esta fecha'}</p>
          {selectedDayAppointments.length ? selectedDayAppointments.map(cita => <article className="agenda-day-appointment" key={cita.id_cita}>
            <div className="agenda-appointment-title"><span className="agenda-specialty-icon"><IconCalendarEvent size={23} aria-hidden="true" /></span><div><h3>{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</h3><p>{appointmentTime(cita)}–{appointmentEnd(cita)}</p></div></div>
            <span className={`agenda-status ${cita.estado === 'pendiente' ? 'pending' : ''}`}>{statusLabel(cita.estado)}</span>
            <dl className="agenda-facts"><div><dt><IconClock size={16} aria-hidden="true" /></dt><dd>{cita.modalidad === 'virtual' ? 'En línea' : 'Presencial'} · {zone}</dd></div></dl>
          </article>) : <div className="agenda-date-empty"><IconCalendarEvent size={36} stroke={1.3} aria-hidden="true" /><p>Sin citas para este día.</p><span>Selecciona otra fecha para consultar tu agenda.</span></div>}
        </section></aside>
      </div></div>
      <div className="order-1">
      <h3 className="mb-3 font-serif text-xl font-semibold text-[#581E4B]">Próximas citas</h3>
      <div className="grid gap-4 lg:grid-cols-3">{upcomingAppointments.map(cita => <article key={cita.id_cita} className={card}>
        <h3 className="font-serif text-lg font-semibold text-[#40373C]">{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</h3>
        <p className="mt-2 text-[13px] text-[#766C72]">
          <span className="inline-flex items-center gap-1.5"><IconCalendarEvent size={15} aria-hidden="true" /> {cita.inicio_local.slice(0, 10)} · {cita.inicio_local.slice(11, 16)} – {cita.fin_local.slice(11, 16)} ({zone})</span>
          <span className="mt-1 flex items-center gap-1.5">{cita.modalidad === 'virtual' ? <IconVideo size={15} aria-hidden="true" /> : <IconMapPin size={15} aria-hidden="true" />} {cita.modalidad === 'virtual' ? 'En línea' : 'Presencial'}</span>
        </p>
        {cita.modalidad === 'presencial' && <p className="mt-2 text-xs">{cita.ubicacion} · {cita.direccion}</p>}
        <span className={estadoPill(cita.estado) + ' mt-3'}>{statusLabel(cita.estado)}</span>
        {canRequestReschedule(cita, 'especialista') && !reagendas.some(item => item.id_cita_original === cita.id_cita && ['pendiente', 'preparando'].includes(item.estado)) &&
          (rescheduleId === cita.id_cita
            ? <SlotForm appointment={cita} token={token} zone={zone} onSubmit={start => askReschedule(cita, start)} onClose={() => setRescheduleId(null)} />
            : <button type="button" className={secondary + ' mt-3 w-full'} onClick={() => setRescheduleId(cita.id_cita)}>Proponer reagenda</button>)}
      </article>)}
      {!upcomingAppointments.length && <p className="text-sm text-[#766C72]">No tienes citas próximas.</p>}</div>
      </div>
      </>}
    </section>}

    {availabilityTab !== 'citas' && <section aria-labelledby="availability-title" className={card + ' max-w-5xl'}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="availability-title" className="font-serif text-2xl font-semibold text-[#581E4B]">{availabilityTab === 'disponibilidad' ? 'Mi disponibilidad' : 'Definir disponibilidad'}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#766C72]">{availabilityTab === 'disponibilidad' ? 'Consulta tus horarios guardados y los días disponibles.' : 'Configura tu consultorio y agrega nuevos horarios.'}</p>
        </div>
        <span className={pillLavanda}><IconClock size={15} aria-hidden="true" />{zone || 'Zona horaria no detectada'}</span>
      </div>

      {availabilityTab === 'definir' && <div aria-label="Definir disponibilidad">
      <section className="mt-6 grid gap-6 rounded-[20px] border border-[#ECE4E7] bg-white p-4 sm:grid-cols-2 sm:p-5" aria-label="Tarifa y consultorio">
        <div className="min-w-0" aria-labelledby="appointment-tariff-title">
          <h3 id="appointment-tariff-title" className="font-semibold text-[#40373C]">Tarifa única de consulta</h3>
          {tariffLoading && <p role="status" className="mt-3 text-sm text-[#766C72]">Consultando tarifa…</p>}
          {!tariffLoading && <form onSubmit={updateTariff} className="mt-4 grid gap-3">
            <input aria-label="Precio de consulta en pesos mexicanos" className={`${input} disabled:cursor-not-allowed disabled:bg-[#F4F1F2] disabled:text-[#766C72]`} type="number" min="0" max="999999.99" step="0.01" required value={tariff} disabled={!tariffEditing || tariffBusy}
              onChange={event => setTariff(event.target.value)} />
            <div className="flex flex-wrap gap-2">
              {tariffEditing ? <>
                <button type="submit" className={primary} disabled={tariffBusy || tariff === ''}>{tariffBusy ? 'Guardando…' : tariffSaved !== null ? 'Guardar precio' : 'Guardar tarifa'}</button>
                {tariffSaved !== null && <button type="button" className={secondary} disabled={tariffBusy} onClick={() => { setTariff(tariffSaved); setTariffEditing(false); setTariffError(''); setTariffNotice('') }}>Cancelar</button>}
              </> : <button type="button" className={secondary} onClick={() => { setTariffEditing(true); setTariffNotice(''); setTariffError('') }}>Cambiar precio</button>}
            </div>
          </form>}
          {tariffNotice && <p role="status" className="mt-2 text-sm text-[#53651C]">{tariffNotice}</p>}
          {tariffError && <p role="alert" className="mt-2 text-sm text-[#A02C41]">{tariffError}</p>}
        </div>

        <form onSubmit={updateOffice} className="grid min-w-0 content-start gap-3 border-t border-[#ECE4E7] pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0" aria-label="Configurar consultorio">
          <h3 className="font-semibold text-[#40373C]">Consultorio</h3>
          {officeLoading && <p role="status" className="text-sm text-[#766C72]">Consultando consultorio…</p>}
          {!officeLoading && <>
            <input aria-label="Dirección del consultorio" className={`${input} disabled:cursor-not-allowed disabled:bg-[#F4F1F2] disabled:text-[#766C72]`} required maxLength={500} value={office.direccion} disabled={!officeEditing || officeBusy}
              onChange={event => setOffice(previous => ({ ...previous, direccion: event.target.value }))} />
            <div className="flex flex-wrap items-center gap-4">
              {officeEditing ? <>
                <button type="submit" className={primary} disabled={officeBusy || !office.direccion.trim()}>{officeBusy ? 'Guardando…' : officeSaved ? 'Guardar dirección' : 'Guardar consultorio'}</button>
                {officeSaved && <button type="button" className={secondary} disabled={officeBusy} onClick={() => { setOffice(officeSaved); setOfficeEditing(false); setOfficeError(''); setOfficeNotice('') }}>Cancelar</button>}
              </> : <button type="button" className={secondary} onClick={() => { setOfficeEditing(true); setOfficeNotice(''); setOfficeError('') }}>Cambiar dirección</button>}
              {officeNotice && <p role="status" className="text-sm text-[#53651C]">{officeNotice}</p>}
              {officeError && <p role="alert" className="text-sm text-[#A02C41]">{officeError}</p>}
            </div>
          </>}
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
          Las franjas indican cuándo estás disponible. El paciente elegirá modalidad; para ofrecer atención presencial, guarda el consultorio arriba.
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
      {outcomes.length > 0 && <ul role="status" className="mt-2 text-sm text-[#A02C41]">{outcomes.map((item, index) => <li key={`${item.fecha}-${index}`}>{item.fecha} {item.hora_inicio}–{item.hora_fin}: {item.error}</li>)}</ul>}
      </div>}

      {availabilityTab === 'disponibilidad' && <div aria-label="Calendario de disponibilidades">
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
          return <li key={item.id_cita} className="rounded-xl border border-[#ECE4E7] bg-white p-3">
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

      <div className="mt-8 border-t border-[#ECE4E7] pt-6">
        <div className="mb-4"><h3 className="font-serif text-xl font-semibold text-[#581E4B]">Franjas guardadas</h3>
          <p className="mt-1 text-xs text-[#766C72]">Selecciona un día para consultar tus horarios.</p></div>
        {franjasLoading && <p role="status" className="mt-4">Consultando franjas…</p>}
        {franjasError && <p role="alert" className="mt-4 text-[#A02C41]">{franjasError}</p>}
        {!franjasLoading && !franjasError && <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
          <section className="min-w-0 rounded-[20px] border border-[#ECE4E7] bg-white p-3 sm:p-5" aria-label="Calendario de disponibilidades">
            <div className="flex items-center gap-2 pb-4">
              <button type="button" className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#ECE4E7] text-[#66515F] hover:bg-[#FCFAF2]" aria-label="Mes anterior" onClick={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1))}><IconChevronLeft size={19} /></button>
              <h4 className="flex-1 text-center font-serif text-lg capitalize text-[#581E4B]" aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(month)}</h4>
              <button type="button" className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#ECE4E7] text-[#66515F] hover:bg-[#FCFAF2]" aria-label="Mes siguiente" onClick={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1))}><IconChevronRight size={19} /></button>
              <button type="button" className="min-h-10 rounded-xl border border-[#ECE4E7] px-3 text-xs font-semibold text-[#581E4B] hover:bg-[#FCFAF2]" onClick={() => { const parsed = parseDate(today); setMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1)); setSelectedDate(today) }}>Hoy</button>
            </div>
            <div className="grid grid-cols-7 pb-2 text-center text-[11px] font-medium text-[#766C72]">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(day => <span key={day}>{day}</span>)}</div>
            <div className="grid grid-cols-7 border-l border-t border-[#EFEAED]">{visibleDays.map(day => {
              const key = dateKey(day)
              const count = franjas.filter(franja => franja.fecha === key).length
              const selected = selectedDate === key
              return <button key={key} type="button" aria-pressed={selected} aria-label={`${new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' }).format(day)}${count ? `, ${count} franjas disponibles` : ', sin disponibilidad'}`}
                onClick={() => setSelectedDate(key)}
                className={`flex min-h-[64px] flex-col items-center gap-1 border-b border-r border-[#EFEAED] p-1.5 text-xs transition-colors focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7A426E] sm:min-h-[78px] ${day.getMonth() !== month.getMonth() ? 'bg-[#FDFCFC] text-[#A9A1A7]' : count ? 'bg-[#F0F3E5] text-[#53651C] hover:bg-[#E6EDDA]' : 'bg-white text-[#40373C] hover:bg-[#FCFAF2]'} ${selected ? 'z-[1] shadow-[inset_0_0_0_2px_#7A426E] !bg-[#F2E8EF] !text-[#581E4B]' : ''}`}>
                <span className={`grid size-7 place-items-center rounded-full ${key === today ? 'bg-[#617223] text-white' : ''}`}>{day.getDate()}</span>
                {count > 0 && <span className="text-[9px] font-semibold sm:text-[10px]">{count} {count === 1 ? 'franja' : 'franjas'}</span>}
              </button>
            })}</div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-[#766C72]"><span className="inline-flex items-center gap-2"><i className="size-3 rounded-sm bg-[#F0F3E5]" /> Con disponibilidad</span><span className="inline-flex items-center gap-2"><i className="size-3 rounded-sm border border-[#ECE4E7] bg-white" /> Sin disponibilidad</span></div>
          </section>
          <section className="rounded-[20px] border border-[#ECE4E7] bg-white p-4 sm:p-5" aria-live="polite" aria-label="Disponibilidad del día seleccionado">
            <h4 className="font-serif text-lg capitalize text-[#581E4B]">{new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' }).format(parseDate(selectedDate))}</h4>
            {(() => { const selectedFranjas = franjas.filter(franja => franja.fecha === selectedDate)
              return <>
                <p className="mb-4 mt-2 text-xs text-[#766C72]">{selectedFranjas.length ? `${selectedFranjas.length} ${selectedFranjas.length === 1 ? 'franja guardada' : 'franjas guardadas'}` : 'No hay disponibilidad registrada para este día.'}</p>
                <ul className="grid gap-3">{selectedFranjas.map(franja => <li key={franja.id_franja} className="rounded-2xl border border-[#ECE4E7] bg-[#FCFAF2] p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#40373C]"><IconClock size={16} aria-hidden="true" />{franja.hora_inicio.slice(0, 5)} – {franja.hora_fin.slice(0, 5)}</p>
                  <p className="mt-2 text-xs text-[#766C72]">Citas de {franja.duracion_minutos} min</p>
                  <div className="mt-3 flex flex-wrap gap-2"><span className={franja.reservable ? pill : pillLavanda}>{franja.reservable ? 'Reservable' : 'No reservable'}</span>{franja.cambio_pendiente && <span className={pillLavanda}>Cambio en curso</span>}</div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                    <button type="button" className="text-sm font-semibold text-[#581E4B] underline" disabled={changeLoading} onClick={event => openChange(franja, event)}>{franja.cambio_pendiente ? 'Ver cambio' : 'Cambiar horario'}</button>
                    {!franja.cambio_pendiente && <button type="button" className="text-sm font-semibold text-[#A02C41] underline" onClick={event => askDeleteAvailability(franja, event)}>Eliminar franja</button>}
                  </div>
                </li>)}</ul>
              </>
            })()}
          </section>
        </div>}
      </div>
      </div>}
    </section>}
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
