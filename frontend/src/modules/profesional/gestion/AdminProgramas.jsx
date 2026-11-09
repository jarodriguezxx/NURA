import { useState } from 'react'
import { IconCheck, IconLeaf, IconPencil, IconPlus } from '@tabler/icons-react'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'

const VACIO_EVENTO = { tipo: 'Taller en vivo', titulo: '', fecha: '', hora: '18:00', duracion: '50 minutos', modalidad: 'En línea', cupo: 10 }

// Events stay exactly as they were: only the group and course administration moved away.
export default function AdminProgramas({ eventos, onEventos }) {
  const [form, setForm] = useState(null) // { index, data }

  function abrirFormulario(index = -1) {
    setForm({ index, data: index === -1 ? { ...VACIO_EVENTO } : { ...eventos[index] } })
  }

  function guardar(event) {
    event.preventDefault()
    const { index, data } = form
    onEventos(index === -1
      ? [...eventos, { id: crypto.randomUUID(), ...data }]
      : eventos.map((item, i) => (i === index ? { ...item, ...data } : item)))
    setForm(null)
  }

  if (form) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setForm(null)}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          ← Volver sin guardar
        </button>
        <section className={card + ' max-w-2xl'}>
          <p className={eyebrow}>{form.index === -1 ? 'CREAR' : 'EDITAR'} · EVENTO</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
            {form.index === -1 ? 'Crear un evento' : 'Ajusta con calma'}
          </h2>
          <form onSubmit={guardar} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="admin-titulo">Título</label>
              <input id="admin-titulo" required minLength={3} value={form.data.titulo}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, titulo: event.target.value } }))}
                className={input} placeholder="Ej. Taller de señales de hambre" />
            </div>
            <div>
              <label className={label} htmlFor="admin-tipo">Tipo</label>
              <select id="admin-tipo" value={form.data.tipo}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, tipo: event.target.value } }))}
                className={input}>
                <option>Taller en vivo</option><option>Plática</option><option>Encuentro</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="admin-cupo">Cupo</label>
              <input id="admin-cupo" type="number" min={1} max={20} value={form.data.cupo}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, cupo: Number(event.target.value) } }))}
                className={input} />
            </div>
            <div>
              <label className={label} htmlFor="admin-fecha">Fecha</label>
              <input id="admin-fecha" type="date" required value={form.data.fecha}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, fecha: event.target.value } }))}
                className={input} />
            </div>
            <div>
              <label className={label} htmlFor="admin-hora">Hora</label>
              <input id="admin-hora" type="time" required value={form.data.hora}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, hora: event.target.value } }))}
                className={input} />
            </div>
            <div>
              <label className={label} htmlFor="admin-duracion">Duración</label>
              <select id="admin-duracion" value={form.data.duracion}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, duracion: event.target.value } }))}
                className={input}>
                <option>45 minutos</option><option>50 minutos</option><option>60 minutos</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="admin-modalidad">Modalidad</label>
              <select id="admin-modalidad" value={form.data.modalidad}
                onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, modalidad: event.target.value } }))}
                className={input}>
                <option>En línea</option><option>Presencial</option><option>En línea y presencial</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-4">
              <button type="submit" className={primary}><IconCheck size={18} aria-hidden /> Guardar {form.index === -1 ? 'nuevo' : 'cambios'}</button>
              <button type="button" className={ghost} onClick={() => setForm(null)}>Cancelar</button>
            </div>
          </form>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Eventos</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Encuentros en vivo</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Aquí organizas los talleres en vivo y las pláticas. Los talleres con actividades y evidencias se administran
          en la pestaña anterior.
        </p>
      </section>

      <button type="button" className={primary} onClick={() => abrirFormulario(-1)}>
        <IconPlus size={18} aria-hidden /> Crear evento
      </button>

      <div className="grid gap-5 lg:grid-cols-3">
        {eventos.map((item, index) => (
          <article key={item.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={pill}><IconLeaf size={14} aria-hidden /> {item.tipo}</span>
            </div>
            <h4 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{item.titulo}</h4>
            <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
              <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{item.fecha} · {item.hora}</li>
              <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{item.duracion}</li>
              <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{item.modalidad}</li>
              <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">Cupo {item.cupo}</li>
            </ul>
            <button type="button" onClick={() => abrirFormulario(index)}
              className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline">
              <IconPencil size={15} aria-hidden /> Editar evento
            </button>
          </article>
        ))}
      </div>
    </div>
  )
}
