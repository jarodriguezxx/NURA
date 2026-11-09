import { useEffect, useState } from 'react'
import { IconCalendarEvent, IconClock, IconPlus, IconVideo } from '@tabler/icons-react'
import { createAvailability, configureAvailability, listAvailability } from '../../../services/agenda.js'
import { dateKey, statusLabel, todayKey } from '../../paciente/agenda/agendaModel.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:opacity-60'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const names = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export function estadoPill(estado) {
  if (estado === 'confirmada') return pill
  if (estado === 'cancelada') return 'inline-flex items-center gap-1.5 rounded-full bg-[#F9EDF1] px-3 py-1.5 text-[11px] font-semibold text-[#A02C41]'
  return pillLavanda
}

export default function ProfessionalAgenda({ citas, token, zone, loading, error, onRefresh }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [range, setRange] = useState(() => ({ start: today, end: dateKey(new Date(Date.now() + 30 * 86400000)) }))
  const [franjas, setFranjas] = useState([])
  const [franjasLoading, setFranjasLoading] = useState(true)
  const [franjasError, setFranjasError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [outcomes, setOutcomes] = useState([])
  const [nuevo, setNuevo] = useState({ tipo: 'fecha', fecha: today, fecha_fin: today, dias_semana: [1],
    hora_inicio: '10:00', hora_fin: '12:00', duracion_minutos: 60, modalidad: 'virtual', ubicacion: '', direccion: '' })
  const [editing, setEditing] = useState(null)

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

  const modalidades = value => value === 'ambas' ? ['presencial', 'virtual'] : [value]
  const withOffice = (value, source) => value.includes('presencial') ? { ubicacion: source.ubicacion, direccion: source.direccion } : {}

  async function save(event) {
    event.preventDefault()
    setNotice('')
    setOutcomes([])
    if (!zone) { setNotice('Configura una zona horaria IANA en el navegador.'); return }
    if (nuevo.hora_inicio >= nuevo.hora_fin || (nuevo.tipo === 'repeticion' && (nuevo.fecha_fin < nuevo.fecha || !nuevo.dias_semana.length))) {
      setNotice('Revisa el intervalo, el período y los días seleccionados.')
      return
    }
    setBusy(true)
    try {
      const modes = modalidades(nuevo.modalidad)
      const data = await createAvailability(token, {
        tipo: nuevo.tipo,
        ...(nuevo.tipo === 'fecha' ? { fecha: nuevo.fecha } : { fecha_inicio: nuevo.fecha, fecha_fin: nuevo.fecha_fin, dias_semana: nuevo.dias_semana }),
        zona_horaria: zone,
        franjas: [{ hora_inicio: nuevo.hora_inicio, hora_fin: nuevo.hora_fin, duracion_minutos: Number(nuevo.duracion_minutos),
          modalidades: modes, ...withOffice(modes, nuevo) }],
      })
      setNotice(`${data.guardadas} franjas guardadas; ${data.rechazadas} rechazadas.`)
      setOutcomes(data.resultados.filter(item => item.error))
      setRefresh(value => value + 1)
      onRefresh()
    } catch (failure) { setNotice(failure.message) }
    finally { setBusy(false) }
  }

  async function saveModes(event) {
    event.preventDefault()
    if (!editing || busy) return
    setBusy(true)
    setNotice('')
    try {
      const modes = modalidades(editing.modalidad)
      await configureAvailability(token, editing.id_franja, { modalidades: modes, ...withOffice(modes, editing) })
      setNotice('Modalidad y consultorio actualizados.')
      setEditing(null)
      setRefresh(value => value + 1)
    } catch (failure) { setNotice(failure.message) }
    finally { setBusy(false) }
  }

  return <div className="space-y-5">
    <section className={banner}><p className={eyebrow}>Agenda profesional</p><h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Mis citas</h2></section>
    {loading && <p role="status">Cargando tus citas…</p>}
    {error && <p role="alert" className="text-[#A02C41]">{error} <button className="underline" onClick={onRefresh}>Reintentar</button></p>}
    {!loading && !error && <section aria-labelledby="appointments-title">
      <h3 id="appointments-title" className="sr-only">Mis citas</h3>
      <p className="text-xs text-[#766C72] mb-4">Se muestran hasta 100 citas más recientes; puede haber anteriores. No es un expediente clínico.</p>
      <div className="grid gap-4 lg:grid-cols-3">{citas.map(cita => <article key={cita.id_cita} className={card}>
        <h3 className="font-serif text-lg font-semibold text-[#40373C]">{cita.nombre_paciente || `Paciente de cita ${cita.id_cita}`}</h3>
        <p className="mt-2 text-[13px] text-[#766C72]">
          <span className="inline-flex items-center gap-1.5"><IconCalendarEvent size={15} aria-hidden="true" /> {cita.inicio_local.slice(0, 10)} · {cita.inicio_local.slice(11, 16)} – {cita.fin_local.slice(11, 16)} ({zone})</span>
          <span className="mt-1 flex items-center gap-1.5"><IconVideo size={15} aria-hidden="true" /> {cita.modalidad === 'virtual' ? 'En línea' : 'Presencial'}</span>
        </p>
        {cita.modalidad === 'presencial' && <p className="mt-2 text-xs">{cita.ubicacion} · {cita.direccion}</p>}
        <span className={estadoPill(cita.estado) + ' mt-3'}>{statusLabel(cita.estado)}</span>
      </article>)}
      {!citas.length && <p className="text-sm text-[#766C72]">No tienes citas registradas.</p>}</div>
    </section>}

    <section aria-labelledby="availability-title" className={card + ' max-w-3xl'}>
      <h2 id="availability-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Mi disponibilidad y modalidad</h2>
      <p className="mt-2 text-sm text-[#766C72]">Las franjas se guardan por fecha. Solo se ofrecen si tienen modalidad configurada. Zona: {zone || 'No detectada'}.</p>
      <div className="mt-4 flex flex-wrap gap-3 items-end">
        <label className="text-xs font-semibold">Desde<input className={input} type="date" value={range.start} onChange={event => setRange(previous => ({ ...previous, start: event.target.value }))} /></label>
        <label className="text-xs font-semibold">Hasta<input className={input} type="date" value={range.end} onChange={event => setRange(previous => ({ ...previous, end: event.target.value }))} /></label>
      </div>
      {franjasLoading && <p role="status" className="mt-4">Consultando franjas…</p>}
      {franjasError && <p role="alert" className="mt-4 text-[#A02C41]">{franjasError}</p>}
      {!franjasLoading && !franjasError && <ul className="mt-5 divide-y divide-[#ECE4E7]">
        {franjas.map(franja => <li key={franja.id_franja} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <p className="flex flex-wrap items-center gap-3 text-sm text-[#40373C]">
            <span className="rounded-full bg-[#EAF0D8] px-3 py-1 text-[11px] font-semibold text-[#617223]">{franja.fecha}</span>
            <span className="inline-flex items-center gap-1.5"><IconClock size={15} aria-hidden="true" /> {franja.hora_inicio.slice(0, 5)} – {franja.hora_fin.slice(0, 5)} · {franja.duracion_minutos} min</span>
            <span className={pillLavanda}>{franja.modalidades?.join(' y ') || 'Sin modalidad'}</span>
          </p>
          <button className="text-sm font-semibold text-[#581E4B] underline" onClick={() => setEditing({ ...franja,
            modalidad: franja.modalidades?.length === 2 ? 'ambas' : franja.modalidades?.[0] || 'virtual',
            ubicacion: franja.ubicacion || '', direccion: franja.direccion || '' })}>Configurar modalidad</button>
        </li>)}
        {!franjas.length && <li className="py-4 text-sm text-[#766C72]">Sin franjas en este período. Los días sin franjas no están disponibles.</li>}
      </ul>}
      {notice && <p role="status" className="mt-4 text-sm text-[#581E4B]">{notice}</p>}
      {outcomes.length > 0 && <ul role="status" className="text-sm text-[#A02C41]">{outcomes.map((item, index) => <li key={`${item.fecha}-${index}`}>{item.fecha} {item.hora_inicio}–{item.hora_fin}: {item.error}</li>)}</ul>}

      {editing && <form className="mt-5 grid gap-3 rounded-[17px] bg-[#FCFAF2] p-4" onSubmit={saveModes}>
        <h3 className="font-semibold">Configurar franja del {editing.fecha}</h3>
        <label>Modalidad<select className={input} value={editing.modalidad} onChange={event => setEditing(previous => ({ ...previous, modalidad: event.target.value }))}>
          <option value="virtual">En línea</option><option value="presencial">Presencial</option><option value="ambas">Ambas</option>
        </select></label>
        {editing.modalidad !== 'virtual' && <><label>Ubicación<input required maxLength={255} className={input} value={editing.ubicacion} onChange={event => setEditing(previous => ({ ...previous, ubicacion: event.target.value }))} /></label>
          <label>Dirección<input required maxLength={500} className={input} value={editing.direccion} onChange={event => setEditing(previous => ({ ...previous, direccion: event.target.value }))} /></label></>}
        <p className="text-xs text-[#766C72]">Si hay citas vigentes, la API no permitirá modificarla.</p>
        <div className="flex flex-wrap gap-3"><button type="submit" className={primary} disabled={busy}>Guardar modalidad</button><button type="button" className="underline" onClick={() => setEditing(null)}>Cerrar</button></div>
      </form>}

      <form onSubmit={save} className="mt-5 grid items-end gap-3 rounded-[17px] bg-[#FCFAF2] p-4 sm:grid-cols-2" aria-label="Agregar franja de disponibilidad">
        <label>Tipo<select className={input} value={nuevo.tipo} onChange={event => setNuevo(previous => ({ ...previous, tipo: event.target.value }))}><option value="fecha">Fecha concreta</option><option value="repeticion">Repetir en período</option></select></label>
        <label>{nuevo.tipo === 'fecha' ? 'Fecha' : 'Desde'}<input className={input} type="date" required value={nuevo.fecha} onChange={event => setNuevo(previous => ({ ...previous, fecha: event.target.value }))} /></label>
        {nuevo.tipo === 'repeticion' && <><label>Hasta<input className={input} type="date" required value={nuevo.fecha_fin} onChange={event => setNuevo(previous => ({ ...previous, fecha_fin: event.target.value }))} /></label>
          <fieldset className="text-sm"><legend>Días de repetición</legend><div className="flex flex-wrap gap-2">{names.map((name, index) => <label key={name} className="flex gap-1 items-center"><input type="checkbox" checked={nuevo.dias_semana.includes(index + 1)} onChange={() => setNuevo(previous => ({ ...previous, dias_semana: previous.dias_semana.includes(index + 1) ? previous.dias_semana.filter(day => day !== index + 1) : [...previous.dias_semana, index + 1] }))} />{name}</label>)}</div></fieldset></>}
        <label>Inicio<input className={input} required type="time" value={nuevo.hora_inicio} onChange={event => setNuevo(previous => ({ ...previous, hora_inicio: event.target.value }))} /></label>
        <label>Fin<input className={input} required type="time" value={nuevo.hora_fin} onChange={event => setNuevo(previous => ({ ...previous, hora_fin: event.target.value }))} /></label>
        <label>Duración de cita (minutos)<input className={input} required type="number" min="1" max="1440" value={nuevo.duracion_minutos} onChange={event => setNuevo(previous => ({ ...previous, duracion_minutos: event.target.value }))} /></label>
        <label>Modalidad<select className={input} value={nuevo.modalidad} onChange={event => setNuevo(previous => ({ ...previous, modalidad: event.target.value }))}><option value="virtual">En línea</option><option value="presencial">Presencial</option><option value="ambas">Ambas</option></select></label>
        {nuevo.modalidad !== 'virtual' && <><label>Ubicación<input required maxLength={255} className={input} value={nuevo.ubicacion} onChange={event => setNuevo(previous => ({ ...previous, ubicacion: event.target.value }))} /></label>
          <label>Dirección<input required maxLength={500} className={input} value={nuevo.direccion} onChange={event => setNuevo(previous => ({ ...previous, direccion: event.target.value }))} /></label></>}
        <button type="submit" className={primary} disabled={busy || !zone}><IconPlus size={18} aria-hidden="true" />{busy ? 'Guardando…' : 'Agregar franja'}</button>
        <p className="text-xs text-[#766C72] sm:col-span-2">La disponibilidad/excepciones del modelo anterior no se mezclan con estas franjas; no hay eliminación ni cambio de horario en esta etapa.</p>
      </form>
    </section>
  </div>
}
