import { useState } from 'react'
import {
  IconArrowLeft,
  IconCalendarEvent,
  IconChevronRight,
  IconClock,
  IconLock,
  IconMapPin,
  IconPencil,
  IconTrash,
  IconUsersGroup,
} from '@tabler/icons-react'
import { formatoDia, formatoHora, ordenarEntradas } from './diarioModel.js'

const pill = 'inline-block rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-block rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const labelHeading = 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[#617223]'

function Visibilidad({ visibilidad }) {
  return visibilidad === 'comunidad'
    ? <span className={pillLavanda}><IconUsersGroup size={14} className="inline align-[-2px]" aria-hidden /> Compartida con mi cohorte</span>
    : <span className={pill}><IconLock size={14} className="inline align-[-2px]" aria-hidden /> Privada</span>
}

function MetricaPill({ children }) {
  return <span className="rounded-full border border-[#ECE4E7] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#581E4B]">{children}</span>
}

function ResumenPills({ entrada }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <MetricaPill>{`Hambre ${entrada.hambre}/10`}</MetricaPill>
      <MetricaPill>{`Atención ${entrada.atencion}/5`}</MetricaPill>
      <MetricaPill>{`Satisfacción ${entrada.satisfaccion}/10`}</MetricaPill>
      {entrada.tipoHambre && <MetricaPill>{`Hambre ${entrada.tipoHambre.toLowerCase()}`}</MetricaPill>}
      {entrada.emociones.slice(0, 3).map(emocion => (
        <span key={emocion} className="rounded-full bg-[#EEE7EC] px-3 py-1.5 text-[11px] font-medium text-[#766C72]">{emocion}</span>
      ))}
      {entrada.emociones.length > 3 && (
        <span className="rounded-full bg-[#EEE7EC] px-3 py-1.5 text-[11px] font-medium text-[#766C72]">
          +{entrada.emociones.length - 3} más
        </span>
      )}
    </div>
  )
}

function EscalaLeida({ title, value, max, low, high }) {
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#40373C]">{title}</p>
        <span className="rounded-full bg-[#EEE7EC] px-3 py-1 text-xs font-bold text-[#581E4B]">{value} / {max}</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EEE7EC]">
        <div className="h-full rounded-full bg-[#7A426E]" style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-[#827780]">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

export default function DiaryHistory({ entries, onBack, onNew }) {
  const [selectedId, setSelectedId] = useState(null)
  const ordenadas = ordenarEntradas(entries)
  const seleccionada = entries.find(entrada => entrada.id === selectedId)

  if (seleccionada) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 pb-8">
        <button type="button" onClick={() => setSelectedId(null)}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver al historial
        </button>
        <section className="rounded-[28px] border border-[#ECE4E7] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECE4E7] pb-5">
            <div>
              <p className={labelHeading}>REGISTRO DE MI DIARIO</p>
              <h3 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">{seleccionada.momento}</h3>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#766C72]">
                <span className="inline-flex items-center gap-1.5"><IconCalendarEvent size={16} aria-hidden /> {formatoDia(seleccionada.fecha)}</span>
                <span className="inline-flex items-center gap-1.5"><IconClock size={16} aria-hidden /> {formatoHora(seleccionada.fecha)}</span>
                {seleccionada.lugar && <span className="inline-flex items-center gap-1.5"><IconMapPin size={16} aria-hidden /> {seleccionada.lugar}</span>}
              </p>
            </div>
            <Visibilidad visibilidad={seleccionada.visibilidad} />
          </div>

          <div className="mt-6 grid gap-8 md:grid-cols-2">
            <div>
              <p className={labelHeading}>ANTES Y DURANTE</p>
              <EscalaLeida title="Hambre al empezar" value={seleccionada.hambre} max={10} low="Nada de hambre" high="Hambre extrema" />
              <p className="mt-4 text-sm text-[#40373C]">Tipo de hambre: <strong className="font-semibold">{seleccionada.tipoHambre}</strong></p>
              <div className="mt-4 flex flex-wrap gap-2">
                {seleccionada.emociones.length
                  ? seleccionada.emociones.map(emocion => (
                    <span key={emocion} className="rounded-full bg-[#EEE7EC] px-3 py-1.5 text-[11px] font-medium text-[#766C72]">{emocion}</span>
                  ))
                  : <small className="text-xs text-[#827780]">No registraste emociones ese día.</small>}
              </div>
              <EscalaLeida title="Atención al comer" value={seleccionada.atencion} max={5} low="Con distracciones" high="Plenamente presente" />
            </div>
            <div>
              <p className={labelHeading}>EL ALIMENTO</p>
              <p className="mt-3 text-sm leading-relaxed text-[#40373C]">{seleccionada.comida}</p>
              <p className={labelHeading + ' mt-6'}>DESPUÉS DE COMER</p>
              <EscalaLeida title="Satisfacción" value={seleccionada.satisfaccion} max={10} low="Sigo con hambre" high="Malestar físico" />
              <EscalaLeida title="Culpa percibida" value={seleccionada.culpa} max={5} low="Sin culpa" high="Culpa intensa" />
              <p className={labelHeading + ' mt-6'}>MIS PENSAMIENTOS</p>
              <p className="mt-3 text-sm leading-relaxed text-[#40373C]">
                {seleccionada.pensamientos || 'Ese día no escribiste reflexiones; también está bien.'}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-5">
            <button type="button" disabled title="Solo diseño: la edición se implementará después"
              className="inline-flex min-h-[50px] cursor-not-allowed items-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white opacity-60">
              <IconPencil size={18} aria-hidden /> Editar registro · Próximamente
            </button>
            <button type="button" disabled title="Solo diseño: la eliminación se implementará después"
              className="inline-flex min-h-[50px] cursor-not-allowed items-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#A02C41] opacity-60">
              <IconTrash size={18} aria-hidden /> Eliminar · Próximamente
            </button>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-[#766C72]">
            Registro de ejemplo. La edición y la eliminación se habilitarán cuando el diario se conecte al backend.
          </p>
        </section>
      </div>
    )
  }

  if (!ordenadas.length) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 pb-8">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
        </button>
        <section className="rounded-[28px] border border-[#ECE4E7] bg-white p-8 text-center">
          <IconCalendarEvent size={38} stroke={1.3} className="mx-auto text-[#7A426E]/60" aria-hidden />
          <h2 className="mt-4 font-serif text-2xl font-semibold text-[#40373C]">Tu historial está vacío por ahora</h2>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[#766C72]">
            Cada registro es un paso de escucha y cuidado. Cuando quieras, anota tu primer momento.
          </p>
          <button type="button" onClick={onNew}
            className="mt-6 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-7 text-sm font-semibold text-white transition hover:bg-[#71305F]">
            Registrar mi primer momento
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
        <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
      </button>
      <header className="rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]">Mi seguimiento</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Historial de mi diario</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Observa tus momentos por fecha y reconoce tus avances con la misma amabilidad con la que los escribiste.
        </p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-xs font-medium text-[#6B5B65]">
          {ordenadas.length} {ordenadas.length === 1 ? 'registro' : 'registros'} · Datos de ejemplo locales
        </p>
      </header>

      <div className="space-y-4">
        {ordenadas.map((entrada, index) => {
          const nuevaEtiqueta = index === 0 || formatoDia(entrada.fecha) !== formatoDia(ordenadas[index - 1].fecha)
          return (
            <div key={entrada.id} className="space-y-2">
              {nuevaEtiqueta && (
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.11em] text-[#766C72]">
                  {formatoDia(entrada.fecha)}
                </p>
              )}
              <button type="button" onClick={() => setSelectedId(entrada.id)}
                className="w-full rounded-[26px] border border-[#ECE4E7] bg-white p-5 text-left transition hover:bg-[#FCFAF2]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-bold leading-snug text-[#40373C]">{entrada.momento}</h3>
                    <p className="mt-1 text-xs text-[#766C72]">Registraste a las {formatoHora(entrada.fecha)}</p>
                    <p className="mt-3 truncate text-sm text-[#766C72]">{entrada.comida}</p>
                  </div>
                  <Visibilidad visibilidad={entrada.visibilidad} />
                </div>
                <ResumenPills entrada={entrada} />
                <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#581E4B] hover:underline">
                  Ver detalle <IconChevronRight size={16} aria-hidden />
                </span>
              </button>
            </div>
          )
        })}
      </div>
      <p className="text-center text-xs leading-relaxed text-[#766C72]">
        Historial de ejemplo: los registros guardados en esta sesión se muestran arriba, sin copias ni juicios.
      </p>
    </div>
  )
}
