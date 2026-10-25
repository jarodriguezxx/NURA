import { useState } from 'react'
import {
  IconCalendarEvent,
  IconClock,
  IconPlus,
  IconVideo,
  IconX,
} from '@tabler/icons-react'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'

export function estadoPill(estado) {
  if (estado === 'Confirmada' || estado === 'Publicada') return pill
  if (estado === 'Rechazada' || estado === 'Eliminada') return 'inline-flex items-center gap-1.5 rounded-full bg-[#F9EDF1] px-3 py-1.5 text-[11px] font-semibold text-[#A02C41]'
  if (estado === 'Ocultada') return 'inline-flex items-center gap-1.5 rounded-full bg-[#EEE9E8] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
  return pillLavanda
}

export default function ProfessionalAgenda({ citas, onChangeCitas, disponibilidad, onChangeDisponibilidad }) {
  const [nuevo, setNuevo] = useState({ dia: 'Lunes', inicio: '10:00', fin: '12:00', modalidad: 'En línea' })

  function cambiarEstado(id, estado) {
    onChangeCitas(citas.map(cita => cita.id === id ? { ...cita, estado } : cita))
  }

  function agregarBloque(event) {
    event.preventDefault()
    if (nuevo.inicio >= nuevo.fin) return
    onChangeDisponibilidad([...disponibilidad, { id: crypto.randomUUID(), ...nuevo }])
  }

  function quitarBloque(id) {
    onChangeDisponibilidad(disponibilidad.filter(bloque => bloque.id !== id))
  }

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Agenda profesional</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Mi semana de consultas</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Confirma, reagenda o libera tus encuentros. Los avisos automáticos a tus pacientes llegan con el backend.
        </p>
      </section>

      <section aria-labelledby="appointments-title">
        <div className="grid gap-4 lg:grid-cols-3">
          {citas.map(cita => (
            <article key={cita.id} className={card}>
              <h3 id={`cita-${cita.id}`} className="font-serif text-lg font-semibold text-[#40373C]">{cita.paciente}</h3>
              <p className="mt-2 text-[13px] text-[#766C72]">
                <span className="inline-flex items-center gap-1.5"><IconCalendarEvent size={15} aria-hidden /> {cita.cuando}</span>
                <span className="mt-1 flex items-center gap-1.5"><IconVideo size={15} aria-hidden /> {cita.modalidad}</span>
              </p>
              <span className={estadoPill(cita.estado) + ' mt-3'}>{cita.estado}</span>
              <dl className={'mt-4 flex flex-wrap gap-2 border-t border-[#ECE4E7] pt-4'}>
                <dt className="sr-only">Acciones de la cita</dt>
                <dd className="flex flex-wrap gap-2">
                  {cita.estado === 'Pendiente' && <button type="button" className={primary} onClick={() => cambiarEstado(cita.id, 'Confirmada')}>Confirmar</button>}
                  {cita.estado === 'Pendiente' && (
                    <button type="button" disabled title="Solo diseño: el reagendamiento llega con el backend"
                      className="inline-flex min-h-[50px] cursor-not-allowed items-center rounded-[16px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] opacity-60">
                      Reagendar
                    </button>
                  )}
                  {(cita.estado === 'Pendiente' || cita.estado === 'Confirmada') && (
                    <button type="button" className="inline-flex min-h-[50px] items-center rounded-[16px] px-3 text-sm font-semibold text-[#A02C41] hover:underline"
                      onClick={() => cambiarEstado(cita.id, 'Rechazada')}>
                      No puedo
                    </button>
                  )}
                  {cita.estado === 'Rechazada' && (
                    <button type="button" className={pill} onClick={() => cambiarEstado(cita.id, 'Pendiente')}>Reactivar solicitud</button>
                  )}
                </dd>
              </dl>
            </article>
          ))}
        </div>
        <p className="mt-5 text-[11px] leading-relaxed text-[#766C72]">
          Citas de ejemplo (29 en diseño). Sin traslapes ni reservas dobles reales: la validación de concurrencia (RF-08) requiere el backend.
        </p>
      </section>

      <section aria-labelledby="availability-title" className={card + ' max-w-3xl'}>
        <h2 id="availability-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Mi disponibilidad y modalidad</h2>
        <p className="mt-2 text-sm text-[#766C72]">Define tus franjas por modalidad (RF-07). Tus pacientes solo verán horarios dentro de ellas.</p>

        <ul className="mt-5 divide-y divide-[#ECE4E7]">
          {disponibilidad.map(bloque => (
            <li key={bloque.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <p className="flex flex-wrap items-center gap-3 text-sm text-[#40373C]">
                <span className="rounded-full bg-[#EAF0D8] px-3 py-1 text-[11px] font-semibold text-[#617223]">{bloque.dia}</span>
                <span className="inline-flex items-center gap-1.5"><IconClock size={15} aria-hidden /> {bloque.inicio} – {bloque.fin}</span>
                <span className={pillLavanda}>{bloque.modalidad}</span>
              </p>
              <button type="button" aria-label={`Quitar el bloque del ${bloque.dia}`}
                className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold text-[#A02C41] hover:underline"
                onClick={() => quitarBloque(bloque.id)}>
                <IconX size={16} aria-hidden /> Quitar
              </button>
            </li>
          ))}
          {!disponibilidad.length && <li className="py-4 text-sm text-[#766C72]">Sin franjas guardadas. Agrega la primera para abrir tu agenda.</li>}
        </ul>

        <form onSubmit={agregarBloque} className="mt-5 grid items-end gap-3 rounded-[17px] bg-[#FCFAF2] p-4 sm:grid-cols-5" aria-label="Agregar franja de disponibilidad">
          <label className="contents" htmlFor="agenda-day">Día
            <select id="agenda-day" value={nuevo.dia} onChange={event => setNuevo(previous => ({ ...previous, dia: event.target.value }))} className={input}>
              {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'].map(dia => <option key={dia}>{dia}</option>)}
            </select>
          </label>
          <label className="contents" htmlFor="agenda-inicio">Inicio
            <select id="agenda-inicio" value={nuevo.inicio} onChange={event => setNuevo(previous => ({ ...previous, inicio: event.target.value }))} className={input}>
              {['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '16:00', '17:00'].map(hora => <option key={hora}>{hora}</option>)}
            </select>
          </label>
          <label className="contents" htmlFor="agenda-fin">Fin
            <select id="agenda-fin" value={nuevo.fin} onChange={event => setNuevo(previous => ({ ...previous, fin: event.target.value }))} className={input}>
              {['10:00', '11:00', '12:00', '13:00', '14:00', '16:00', '18:00', '19:00', '20:00'].map(hora => <option key={hora}>{hora}</option>)}
            </select>
          </label>
          <label className="contents" htmlFor="agenda-modalidad">Modalidad
            <select id="agenda-modalidad" value={nuevo.modalidad} onChange={event => setNuevo(previous => ({ ...previous, modalidad: event.target.value }))} className={input}>
              <option>En línea</option><option>Presencial</option>
            </select>
          </label>
          <button type="submit" className={primary + ' sm:justify-self-stretch'}>
            <IconPlus size={18} aria-hidden /> Agregar franja
          </button>
          {nuevo.inicio >= nuevo.fin && <p role="alert" className="sm:col-span-5 rounded-[12px] bg-[#F9EDF1] px-4 py-2 text-xs font-semibold text-[#A02C41]">El fin debe ser mayor que el inicio.</p>}
        </form>
        <p className="mt-4 text-[11px] leading-relaxed text-[#766C72]">
          Disponibilidad de ejemplo: la validación de traslapes con citas ya reservadas (RF-08) se conectará con el backend.
        </p>
      </section>
    </div>
  )
}
