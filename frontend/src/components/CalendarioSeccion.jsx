import { Fragment, useState } from 'react'
import { IconArrowRight, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { calendarDays, dateKey, parseDate, sortedAppointments, todayKey } from '../modules/paciente/agenda/agendaModel.js'
import { safeLink } from './AgendaActivitySessions.jsx'
import DetalleDiaMovil, { usePanelDia } from './DetalleDiaMovil.jsx'
import CalendarioRejilla, { CalendarioLeyenda, longDate } from './CalendarioRejilla.jsx'

// Cascarón visual compartido del calendario de solo lectura (paciente y especialista).
// El estado del mes vive en useCalendarioEstado; cada envoltorio construye su índice
// de días y pasa sus propias filas de detalle. La rejilla y la leyenda se comparten
// también con Citas y Mi disponibilidad (CalendarioRejilla.jsx).

export { dotActividad, dotFicha, dotPendiente, dotSesion, longDate } from './CalendarioRejilla.jsx'
export const shortDate = key => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(parseDate(key))

export const chip = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold'
export const chipEstado = chip + ' bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'
export const blockTitle = 'font-serif text-lg font-semibold text-ink dark:text-[#f1e6ee]'
export const muted = 'text-sm text-muted dark:text-[#a89ca2]'
export const actionLink = 'inline-flex items-center gap-1.5 text-sm font-semibold text-lila-700 hover:underline dark:text-[#e6d9f7]'
export const cardRow = 'rounded-xl border border-line bg-white/70 p-3 dark:border-white/10 dark:bg-[#2a2330]'
export const cardRowPendiente = 'rounded-xl border border-rosa-200 bg-rosa-50 p-3 text-sm dark:border-white/10 dark:bg-[#2a2330]'

// Estado de mes/selección compartido: devuelve el rango visible (start/end) para que
// cada envoltorio consulte sesiones y franjas del mes que se muestra.
export function useCalendarioEstado(today) {
  const [month, setMonth] = useState(() => { const date = parseDate(today); return new Date(date.getFullYear(), date.getMonth(), 1) })
  const [selected, setSelected] = useState(today)

  const days = calendarDays(month.getFullYear(), month.getMonth())
  const start = dateKey(days[0])
  const end = dateKey(days[days.length - 1])

  function changeMonth(next) {
    setMonth(next)
    const primero = dateKey(new Date(next.getFullYear(), next.getMonth(), 1))
    const ultimo = dateKey(new Date(next.getFullYear(), next.getMonth() + 1, 0))
    if (selected < primero || selected > ultimo) setSelected(primero)
  }

  function selectDay(key) {
    setSelected(key)
    const date = parseDate(key)
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }

  function goToday() {
    const date = parseDate(today)
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    setSelected(today)
  }

  return { month, selected, days, start, end, changeMonth, selectDay, goToday }
}

export function hoyDe(zone) {
  return zone ? todayKey(zone) : dateKey(new Date())
}

export function SesionRow({ sesion, onOpen }) {
  const link = safeLink(sesion.enlace)
  return <li className="rounded-xl border border-[#DBE3F2] bg-[#F4F7FC] p-3 text-sm dark:border-white/10 dark:bg-[#2a2330]">
    <p className="font-semibold text-[#40373C] dark:text-[#E6DFE3]">
      {onOpen
        ? <button type="button" className="text-left hover:underline" onClick={() => onOpen(sesion)}>{sesion.nombre}</button>
        : sesion.nombre}
    </p>
    <p className="mt-1 text-[#4D5B73] dark:text-[#a89ca2]">
      {sesion.tipo_programa} · {sesion.modalidad}{sesion.hora && ` · ${sesion.hora.slice(0, 5)} (UTC Pacífico (Mazatlán))`}
    </p>
    {sesion.sede && <p className="mt-1 break-words text-[#4D5B73] dark:text-[#a89ca2]">{sesion.sede}</p>}
    {link && <a className="mt-2 inline-block font-semibold text-[#581E4B] underline dark:text-[#e6d9f7]"
      href={link} target="_blank" rel="noreferrer">Abrir sesión</a>}
  </li>
}

export function FechaActividadRow({ etiqueta, nombre, tipo_programa, inscrito, onOpen }) {
  return <li className={cardRow}>
    <p className="font-semibold text-ink dark:text-[#f1e6ee]">
      {onOpen
        ? <button type="button" className="text-left hover:underline" onClick={onOpen}>{etiqueta} de {nombre}</button>
        : `${etiqueta} de ${nombre}`}
    </p>
    <p className={muted + ' mt-1'}>
      {tipo_programa} · {inscrito ? 'Inscrita' : 'Disponible'} · fecha de la actividad
    </p>
  </li>
}

export function FichaRow({ titulo, tipo, nombre, onOpen }) {
  return <li className={cardRow}>
    <p className="font-semibold text-ink dark:text-[#f1e6ee]">
      {onOpen
        ? <button type="button" className="text-left hover:underline" onClick={onOpen}>{titulo}</button>
        : titulo}
    </p>
    <p className={muted + ' mt-1'}>
      {tipo} · {nombre} · se abrió este día
    </p>
  </li>
}

export default function CalendarioSeccion({
  tituloId = 'calendario-inicio-title', titulo, descripcion,
  today, month, selected, onChangeMonth, onSelectDay, onToday,
  legend = [], citaDots, index, loading, error, onRefresh, onSesion,
  notes = [], renderCita, renderPendiente, renderFecha = FechaActividadRow, renderFicha = FichaRow,
  emptyText = 'No tienes citas, sesiones ni fechas de actividades este día.',
  proxima = null, footer = null,
}) {
  const panel = usePanelDia()
  const day = index.get(selected) || { citas: [], sesiones: [], fichas: [], fechas: [], pendientes: [] }
  const dayCitas = sortedAppointments(day.citas)
  const counts = {
    citas: dayCitas.length,
    sesiones: day.sesiones.length,
    fichas: day.fichas.length,
    fechas: day.fechas.length,
    pendientes: day.pendientes.length,
  }

  return <section aria-labelledby={tituloId} className="nura-card mt-8 p-5 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={tituloId} className="font-serif text-2xl font-semibold text-ink dark:text-[#f1e6ee]">{titulo}</h2>
        <p className={muted + ' mt-1'}>{descripcion}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <button type="button" className="nura-btn nura-btn-ghost !min-h-10 !px-3" aria-label="Mes anterior"
          onClick={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
          <IconChevronLeft size={18} aria-hidden="true" />
        </button>
        <h3 aria-live="polite" className="min-w-36 text-center text-sm font-semibold capitalize text-ink dark:text-[#f1e6ee]">
          {new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(month)}
        </h3>
        <button type="button" className="nura-btn nura-btn-ghost !min-h-10 !px-3" aria-label="Mes siguiente"
          onClick={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
          <IconChevronRight size={18} aria-hidden="true" />
        </button>
        <button type="button" className="nura-btn nura-btn-soft !min-h-10 !px-4" onClick={onToday}>
          Hoy
        </button>
      </div>
    </div>

    <CalendarioLeyenda legend={legend} />

    {loading && <p role="status" className={muted + ' mt-4'}>Cargando tus citas…</p>}
    {error && <p role="alert" className="mt-4 rounded-xl border border-rosa-200 bg-rosa-50 px-4 py-3 text-sm text-[#8B2C41] dark:border-white/10 dark:bg-[#2a2330] dark:text-[#f2c9d4]">
      {error} Los datos pueden estar desactualizados. <button type="button" className="font-semibold underline" onClick={onRefresh}>Volver a intentar</button>
    </p>}

    {!loading && <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div>
        <p className="mb-2.5 text-xs text-muted dark:text-[#a89ca2]">
          Selecciona un día para ver el detalle. Cada barra representa un evento o pendiente según su categoría.
        </p>
        <CalendarioRejilla month={month} today={today} selected={selected}
          onSelectDay={(key, event) => { onSelectDay(key); panel.show(event.currentTarget) }} porDia={index} citaDots={citaDots}
          labelFor={({ key, date, counts: c }) => `${longDate(key)} de ${date.getFullYear()}, ${c.citas} ${c.citas === 1 ? 'cita' : 'citas'}, ${c.sesiones} ${c.sesiones === 1 ? 'sesión' : 'sesiones'} de actividades${c.fichas ? `, ${c.fichas} ${c.fichas === 1 ? 'ficha abierta' : 'fichas abiertas'}` : ''}, ${c.fechas} ${c.fechas === 1 ? 'fecha de actividad' : 'fechas de actividades'}${c.pendientes ? `, ${c.pendientes} pendiente${c.pendientes === 1 ? '' : 's'}` : ''}`} />
      </div>

      <DetalleDiaMovil panel={panel} title={longDate(selected)}>
      <aside className="rounded-[22px] border border-line bg-white/70 p-4 dark:border-white/10 dark:bg-[#2a2330]" aria-label="Detalle del día seleccionado">
        <h4 className={blockTitle + ' day-sheet-inline-title capitalize'}>{longDate(selected)}</h4>
        <p role="status" className={muted + ' mt-1'}>
          {counts.citas || counts.sesiones || counts.fichas || counts.fechas || counts.pendientes
            ? `${counts.citas} ${counts.citas === 1 ? 'cita' : 'citas'} · ${counts.sesiones} ${counts.sesiones === 1 ? 'sesión' : 'sesiones'}${counts.fichas ? ` · ${counts.fichas} ${counts.fichas === 1 ? 'ficha abierta' : 'fichas abiertas'}` : ''} · ${counts.fechas} ${counts.fechas === 1 ? 'fecha de actividad' : 'fechas de actividades'}${counts.pendientes ? ` · ${counts.pendientes} ${counts.pendientes === 1 ? 'pendiente' : 'pendientes'}` : ''}`
            : error ? 'No pudimos actualizar tus citas. Vuelve a intentar para confirmar los horarios.' : emptyText}
        </p>

        {notes.map((nota, posicion) => <p key={posicion} role="status" className={muted + ' mt-3'}>{nota}</p>)}

        {counts.citas > 0 && <ul className="mt-3 grid gap-2">
          {dayCitas.map(cita => <Fragment key={cita.id_cita}>{renderCita(cita)}</Fragment>)}
        </ul>}

        {counts.sesiones > 0 && <ul className="mt-3 grid gap-2" aria-label="Sesiones de actividades">
          {day.sesiones.map(sesion => <SesionRow key={`${sesion.id_actividad}-${sesion.fecha}-${sesion.hora || ''}`} sesion={sesion} onOpen={onSesion} />)}
        </ul>}

        {counts.fichas > 0 && <ul className="mt-3 grid gap-2" aria-label="Fichas abiertas">
          {day.fichas.map((ficha, posicion) => <Fragment key={`${ficha.id_ficha}-${posicion}`}>{renderFicha(ficha, posicion)}</Fragment>)}
        </ul>}

        {counts.fechas > 0 && <ul className="mt-3 grid gap-2" aria-label="Fechas de actividades">
          {day.fechas.map((fecha, posicion) => <Fragment key={`${fecha.id_actividad}-${fecha.etiqueta}-${posicion}`}>{renderFecha(fecha, posicion)}</Fragment>)}
        </ul>}

        {counts.pendientes > 0 && <ul className="mt-3 grid gap-2" aria-label="Pendientes del día">
          {day.pendientes.map((item, posicion) => <Fragment key={`${item.tipo}-${item.id_cita || item.id || item.fecha}-${posicion}`}>{renderPendiente(item, posicion)}</Fragment>)}
        </ul>}

        {!counts.citas && !counts.sesiones && !counts.fichas && !counts.fechas && !counts.pendientes && proxima && <button type="button"
          className={actionLink + ' mt-3 text-left'} onClick={() => onSelectDay(proxima.fecha)}>
          Próxima sesión · {proxima.nombre} · {shortDate(proxima.fecha)}
          <IconArrowRight size={15} aria-hidden="true" />
        </button>}

        {footer && <button type="button" className="nura-btn nura-btn-soft mt-4 w-full" onClick={footer.onClick}>
          {footer.label} <IconArrowRight size={16} aria-hidden="true" />
        </button>}
      </aside>
      </DetalleDiaMovil>
    </div>}
  </section>
}
