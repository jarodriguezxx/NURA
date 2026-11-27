import { Fragment, useState } from 'react'
import { IconArrowRight, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { calendarDays, dateKey, parseDate, sortedAppointments, todayKey } from '../modules/paciente/agenda/agendaModel.js'
import { safeLink } from './AgendaActivitySessions.jsx'

// Cascarón visual compartido del calendario de solo lectura (paciente y especialista).
// El estado del mes vive en useCalendarioEstado; cada envoltorio construye su índice
// de días y pasa sus propias filas de detalle.

export const longDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(key))
export const shortDate = key => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(parseDate(key))
export const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export const dotSesion = 'bg-[#375B94]'
export const dotPendiente = 'bg-[#A02C41]'
const dayFill = color => ({ 'bg-salvia-600': '#C7DD8B', 'bg-lila-500': '#D8B9EE', [dotSesion]: '#B4D2F4', [dotPendiente]: '#EFACB8' })[color] || '#DFD9DF'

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

export function SesionRow({ sesion }) {
  const link = safeLink(sesion.enlace)
  return <li className="rounded-xl border border-[#DBE3F2] bg-[#F4F7FC] p-3 text-sm dark:border-white/10 dark:bg-[#2a2330]">
    <p className="font-semibold text-[#40373C] dark:text-[#E6DFE3]">{sesion.nombre}</p>
    <p className="mt-1 text-[#4D5B73] dark:text-[#a89ca2]">
      {sesion.tipo_programa} · {sesion.modalidad}{sesion.hora && ` · ${sesion.hora.slice(0, 5)} (Mazatlán)`}
    </p>
    {sesion.sede && <p className="mt-1 break-words text-[#4D5B73] dark:text-[#a89ca2]">{sesion.sede}</p>}
    {link && <a className="mt-2 inline-block font-semibold text-[#581E4B] underline dark:text-[#e6d9f7]"
      href={link} target="_blank" rel="noreferrer">Abrir sesión</a>}
  </li>
}

export default function CalendarioSeccion({
  tituloId = 'calendario-inicio-title', titulo, descripcion,
  today, month, selected, onChangeMonth, onSelectDay, onToday,
  legend = [], citaDots, index, loading, error, onRefresh,
  notes = [], renderCita, renderPendiente,
  emptyText = 'No tienes citas ni sesiones este día.',
  proxima = null, footer = null,
}) {
  const day = index.get(selected) || { citas: [], sesiones: [], pendientes: [] }
  const dayCitas = sortedAppointments(day.citas)
  const counts = {
    citas: dayCitas.length,
    sesiones: day.sesiones.length,
    pendientes: day.pendientes.length,
  }
  const days = calendarDays(month.getFullYear(), month.getMonth())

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

    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted dark:text-[#a89ca2]" aria-label="Leyenda">
      {legend.map(item => <li key={item.label} className="flex items-center gap-1.5">
        <i className="size-3.5 rounded border border-black/20" style={{ backgroundColor: dayFill(item.color) }} aria-hidden="true" />{item.label}
      </li>)}
    </ul>

    {loading && <p role="status" className={muted + ' mt-4'}>Cargando tus citas…</p>}
    {error && <p role="alert" className="mt-4 rounded-xl border border-rosa-200 bg-rosa-50 px-4 py-3 text-sm text-[#8B2C41] dark:border-white/10 dark:bg-[#2a2330] dark:text-[#f2c9d4]">
      {error} Los datos pueden estar desactualizados. <button type="button" className="font-semibold underline" onClick={onRefresh}>Volver a intentar</button>
    </p>}

    {!loading && <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div>
        <p className="mb-2.5 text-xs text-muted dark:text-[#a89ca2]">
          Selecciona un día para ver el detalle. Cada barra representa un evento o pendiente según su categoría.
        </p>
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted dark:text-[#a89ca2]" aria-hidden="true">
          {weekdays.map(nombre => <span key={nombre}>{nombre}</span>)}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {days.map(date => {
            const key = dateKey(date)
            const markers = index.get(key)
            const cantidad = {
              citas: markers?.citas?.length || 0,
              sesiones: markers?.sesiones?.length || 0,
              pendientes: markers?.pendientes?.length || 0,
            }
            const fuera = date.getMonth() !== month.getMonth()
            const bars = [
              ...(markers?.citas || []).map(cita => citaDots(cita)),
              ...Array(cantidad.sesiones).fill(dotSesion),
              ...Array(cantidad.pendientes).fill(dotPendiente),
            ]
            const visibles = bars.slice(0, 4)
            const resto = bars.length - visibles.length
            const total = cantidad.citas + cantidad.sesiones + cantidad.pendientes
            return <button key={key} type="button" aria-pressed={selected === key} aria-current={key === today ? 'date' : undefined}
              aria-label={`${longDate(key)} de ${date.getFullYear()}, ${cantidad.citas} ${cantidad.citas === 1 ? 'cita' : 'citas'}, ${cantidad.sesiones} ${cantidad.sesiones === 1 ? 'sesión' : 'sesiones'} de actividades${cantidad.pendientes ? `, ${cantidad.pendientes} pendiente${cantidad.pendientes === 1 ? '' : 's'}` : ''}`}
              onClick={() => onSelectDay(key)}
              className={`flex min-h-[76px] flex-col items-center gap-1 rounded-2xl border px-1 pb-1.5 pt-1.5 transition-colors ${fuera && !total ? 'opacity-40' : ''} ${selected === key ? 'border-[#581E4B] bg-lila-100 ring-2 ring-inset ring-[#581E4B] dark:bg-[#3a2f4d]' : 'border-transparent hover:ring-2 hover:ring-inset hover:ring-[#65515F]'}`}>
              <span className={`grid size-8 place-items-center rounded-full text-sm font-semibold ${key === today ? 'bg-[#581E4B] text-white' : 'text-ink dark:text-[#f1e6ee]'}`}>
                {date.getDate()}
              </span>
              {bars.length > 0 && <span className="flex w-full flex-col gap-[3px] px-1.5" aria-hidden="true">
                {visibles.map((color, posicion) => <i key={posicion} className="block h-1 w-full rounded-full"
                  style={{ backgroundColor: dayFill(color) }} />)}
                {resto > 0 && <span className="text-center text-[10px] font-semibold leading-none text-muted dark:text-[#a89ca2]">+{resto}</span>}
              </span>}
            </button>
          })}
        </div>
      </div>

      <aside className="rounded-[22px] border border-line bg-white/70 p-4 dark:border-white/10 dark:bg-[#2a2330]" aria-label="Detalle del día seleccionado">
        <h4 className={blockTitle + ' capitalize'}>{longDate(selected)}</h4>
        <p role="status" className={muted + ' mt-1'}>
          {counts.citas || counts.sesiones || counts.pendientes
            ? `${counts.citas} ${counts.citas === 1 ? 'cita' : 'citas'} · ${counts.sesiones} ${counts.sesiones === 1 ? 'sesión' : 'sesiones'}${counts.pendientes ? ` · ${counts.pendientes} ${counts.pendientes === 1 ? 'pendiente' : 'pendientes'}` : ''}`
            : error ? 'No pudimos actualizar tus citas. Vuelve a intentar para confirmar los horarios.' : emptyText}
        </p>

        {notes.map((nota, posicion) => <p key={posicion} role="status" className={muted + ' mt-3'}>{nota}</p>)}

        {counts.citas > 0 && <ul className="mt-3 grid gap-2">
          {dayCitas.map(cita => <Fragment key={cita.id_cita}>{renderCita(cita)}</Fragment>)}
        </ul>}

        {counts.sesiones > 0 && <ul className="mt-3 grid gap-2" aria-label="Sesiones de actividades">
          {day.sesiones.map(sesion => <SesionRow key={`${sesion.id_actividad}-${sesion.fecha}-${sesion.hora || ''}`} sesion={sesion} />)}
        </ul>}

        {counts.pendientes > 0 && <ul className="mt-3 grid gap-2" aria-label="Pendientes del día">
          {day.pendientes.map((item, posicion) => <Fragment key={`${item.tipo}-${item.id_cita || item.id || item.fecha}-${posicion}`}>{renderPendiente(item, posicion)}</Fragment>)}
        </ul>}

        {!counts.citas && !counts.sesiones && !counts.pendientes && proxima && <button type="button"
          className={actionLink + ' mt-3 text-left'} onClick={() => onSelectDay(proxima.fecha)}>
          Próxima sesión · {proxima.nombre} · {shortDate(proxima.fecha)}
          <IconArrowRight size={15} aria-hidden="true" />
        </button>}

        {footer && <button type="button" className="nura-btn nura-btn-soft mt-4 w-full" onClick={footer.onClick}>
          {footer.label} <IconArrowRight size={16} aria-hidden="true" />
        </button>}
      </aside>
    </div>}
  </section>
}
