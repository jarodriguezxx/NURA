import { useState } from 'react'
import { createWorkshop, updateWorkshop } from '../../../services/talleres.js'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'

export const VACIO_TALLER = { nombre: '', descripcion: '', tema: '', fecha_inicio: '', fecha_fin: '', modalidad: 'En línea', cupo_maximo: 10, estado: 'Borrador' }

function iso(valor) {
  return valor ? String(valor).slice(0, 10) : ''
}

// Shared create/edit form for one workshop. taller === null means "create".
export default function TallerForm({ token, taller, onGuardado, onCancel }) {
  const [datos, setDatos] = useState(() => taller
    ? { nombre: taller.nombre, descripcion: taller.descripcion || '', tema: taller.tema || '',
        fecha_inicio: iso(taller.fecha_inicio),
        fecha_fin: iso(taller.fecha_fin), modalidad: taller.modalidad, cupo_maximo: taller.cupo_maximo,
        estado: taller.estado }
    : { ...VACIO_TALLER })
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cambiar = campo => event => setDatos(previo => ({ ...previo, [campo]: event.target.value }))

  async function guardar(event) {
    event.preventDefault()
    setGuardando(true)
    setError('')
    const payload = {
      ...datos,
      nombre: datos.nombre.trim(),
      descripcion: (datos.descripcion || '').trim() || null,
      tema: (datos.tema || '').trim() || null,
      fecha_inicio: datos.fecha_inicio || null,
      fecha_fin: datos.fecha_fin || null,
      cupo_maximo: Number(datos.cupo_maximo),
    }
    try {
      const guardado = taller ? await updateWorkshop(token, taller.id, payload) : await createWorkshop(token, payload)
      onGuardado({ ...taller, ...guardado })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className={card + ' max-w-2xl'}>
      <p className={eyebrow}>{taller ? 'EDITAR' : 'CREAR'} · TALLER</p>
      <h2 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
        {taller ? 'Ajusta los datos del taller' : 'Crear un taller nuevo'}
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
        Los talleres son espacios de práctica sin evaluación ni fechas límite: cada participante avanza a su ritmo.
      </p>
      <form onSubmit={guardar} className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={label} htmlFor="taller-nombre">Nombre</label>
          <input id="taller-nombre" required minLength={3} maxLength={120} value={datos.nombre}
            onChange={cambiar('nombre')} className={input} placeholder="Ej. Alimentación consciente" />
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="taller-descripcion">Descripción</label>
          <textarea id="taller-descripcion" rows={3} maxLength={2000} value={datos.descripcion}
            onChange={cambiar('descripcion')} className={input} placeholder="Una frase amable que presente el taller" />
        </div>
        <div>
          <label className={label} htmlFor="taller-tema">Tema (opcional)</label>
          <input id="taller-tema" maxLength={120} value={datos.tema}
            onChange={cambiar('tema')} className={input} placeholder="Ej. Alimentación" />
          <small className="mt-1.5 block text-[11px] leading-relaxed text-[#766C72]">
            Las ediciones del mismo tema se numeran solas (p. ej. «Alimentación · Edición 2»).
          </small>
        </div>
        <div>
          <label className={label} htmlFor="taller-inicio">Fecha de inicio</label>
          <input id="taller-inicio" type="date" value={datos.fecha_inicio} onChange={cambiar('fecha_inicio')} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="taller-fin">Fecha de cierre</label>
          <input id="taller-fin" type="date" value={datos.fecha_fin} onChange={cambiar('fecha_fin')} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="taller-modalidad">Modalidad</label>
          <select id="taller-modalidad" value={datos.modalidad} onChange={cambiar('modalidad')} className={input}>
            <option>En línea</option><option>Presencial</option><option>En línea y presencial</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="taller-cupo">Cupo máximo</label>
          <input id="taller-cupo" type="number" min={1} max={100} required value={datos.cupo_maximo}
            onChange={cambiar('cupo_maximo')} className={input} />
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="taller-estado">Estado</label>
          <select id="taller-estado" value={datos.estado} onChange={cambiar('estado')} className={input}>
            <option>Borrador</option><option>Publicado</option><option>Cerrado</option>
          </select>
          <small className="mt-1.5 block text-[11px] text-[#766C72]">
            Solo los talleres publicados aparecen a las participantes inscritas.
          </small>
        </div>
        {error && <p role="alert" className={errorClass + ' sm:col-span-2'}>{error}</p>}
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-4">
          <button type="submit" className={primary} disabled={guardando}>
            {guardando ? 'Guardando…' : `Guardar ${taller ? 'cambios' : 'taller'}`}
          </button>
          <button type="button" className={ghost} onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </section>
  )
}
