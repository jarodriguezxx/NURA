import { calendarDays, dateKey, parseDate } from '../modules/paciente/agenda/agendaModel.js'

// Rejilla y leyenda compartidas por el Inicio, Citas y Mi disponibilidad.
// Cada vista construye su propio índice de días y decide el texto accesible;
// aquí solo se dibuja el formato común: celdas redondeadas, barras y selección.

export const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const longDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(key))

export const dotSesion = 'bg-[#375B94]'
export const dotFicha = 'bg-[#8E6BC2]'
export const dotActividad = 'bg-[#A56A2A]'
export const dotDisponibilidad = 'bg-[#5E9B84]'
export const dotPendiente = 'bg-[#B87C0B]'
export const dayFill = color => ({
  'bg-salvia-600': '#6F8C35',
  'bg-lila-200': '#418B53', 'bg-lila-700': '#D9AA00',
  [dotSesion]: '#3979BA', [dotFicha]: '#9860B5',
  [dotActividad]: '#C25424', [dotDisponibilidad]: '#278574',
  [dotPendiente]: '#B87C0B',
})[color] || '#DFD9DF'

const colorPorCategoria = {
  sesiones: dotSesion,
  fichas: dotFicha,
  fechas: dotActividad,
  disponibilidad: dotDisponibilidad,
  pendientes: dotPendiente,
}

export function barrasPorDia(markers = {}, citaDots = () => undefined) {
  const barras = (markers.citas || []).map(citaDots)
  for (const [categoria, color] of Object.entries(colorPorCategoria)) {
    barras.push(...Array(markers[categoria]?.length || 0).fill(color))
  }
  return barras
}

export function CalendarioLeyenda({ legend = [] }) {
  return <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted dark:text-[#a89ca2]" aria-label="Leyenda">
    {legend.map(item => <li key={item.label} className="flex items-center gap-1.5">
      <i className="size-3.5 rounded border border-black/20" style={{ backgroundColor: dayFill(item.color) }} aria-hidden="true" />{item.label}
    </li>)}
  </ul>
}

export default function CalendarioRejilla({
  month, today, selected, onSelectDay, porDia = new Map(), citaDots, labelFor,
}) {
  const days = calendarDays(month.getFullYear(), month.getMonth())
  return <div>
    <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted dark:text-[#a89ca2]" aria-hidden="true">
      {weekdays.map(nombre => <span key={nombre}>{nombre}</span>)}
    </div>
    <div className="mt-1.5 grid grid-cols-7 gap-1.5">
      {days.map(date => {
        const key = dateKey(date)
        const markers = porDia.get(key)
        const counts = {
          citas: markers?.citas?.length || 0,
          sesiones: markers?.sesiones?.length || 0,
          fichas: markers?.fichas?.length || 0,
          fechas: markers?.fechas?.length || 0,
          disponibilidad: markers?.disponibilidad?.length || 0,
          pendientes: markers?.pendientes?.length || 0,
        }
        const barras = barrasPorDia(markers, citaDots)
        const visibles = barras.slice(0, 4)
        const resto = barras.length - visibles.length
        const total = Object.values(counts).reduce((suma, valor) => suma + valor, 0)
        const fuera = date.getMonth() !== month.getMonth()
        return <button key={key} type="button" aria-pressed={selected === key} aria-current={key === today ? 'date' : undefined}
          aria-label={labelFor ? labelFor({ key, date, counts, total }) : `${longDate(key)} de ${date.getFullYear()}`}
          onClick={event => onSelectDay(key, event)}
          className={`flex min-h-[76px] flex-col items-center gap-1 rounded-2xl border px-1 pb-1.5 pt-1.5 transition-colors ${fuera && !total ? 'opacity-40' : ''} ${selected === key ? 'border-[#581E4B] bg-lila-100 ring-2 ring-inset ring-[#581E4B] dark:bg-[#3a2f4d]' : 'border-transparent hover:ring-2 hover:ring-inset hover:ring-[#65515F]'}`}>
          <span className={`grid size-8 place-items-center rounded-full text-sm font-semibold ${key === today ? 'bg-[#581E4B] text-white' : 'text-ink dark:text-[#f1e6ee]'}`}>
            {date.getDate()}
          </span>
          {barras.length > 0 && <span className="flex w-full flex-col gap-[3px] px-1.5" aria-hidden="true">
            {visibles.map((color, posicion) => <i key={posicion} className="block h-1.5 w-full rounded-full"
              style={{ backgroundColor: dayFill(color) }} />)}
            {resto > 0 && <span className="text-center text-[10px] font-semibold leading-none text-muted dark:text-[#a89ca2]">+{resto}</span>}
          </span>}
        </button>
      })}
    </div>
  </div>
}
