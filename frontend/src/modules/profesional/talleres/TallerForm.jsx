import { useState } from 'react'
import { IconPlus, IconX } from '@tabler/icons-react'
import { createWorkshop, updateWorkshop } from '../../../services/talleres.js'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const chip = 'inline-flex items-center gap-1.5 rounded-full bg-[#EDE5F7] px-3 py-1.5 text-[12px] font-semibold text-[#5B3E8A]'

export const VACIO_TALLER = { nombre: '', descripcion: '', palabras_clave: [], fecha_inicio: '', fecha_fin: '',
                              modalidad: 'En línea', cupo_maximo: 10, estado: 'Borrador' }

function iso(valor) {
  return valor ? String(valor).slice(0, 10) : ''
}

// Duration between the two dates, shown as weeks (or days when it is short).
function duracion(inicio, fin) {
  if (!inicio || !fin) return null
  const a = new Date(inicio)
  const b = new Date(fin)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return null
  const dias = Math.round((b - a) / 86400000)
  if (dias === 0) return 'Un mismo día'
  if (dias < 14) return `${dias} días`
  return `≈ ${Math.round(dias / 7)} semanas`
}

// Shared create/edit form for one workshop. taller === null means "create".
export default function TallerForm({ token, taller, onGuardado, onCancel }) {
  const [datos, setDatos] = useState(() => taller
    ? { nombre: taller.nombre, descripcion: taller.descripcion || '',
        palabras_clave: (taller.palabras_clave || []).slice(),
        fecha_inicio: iso(taller.fecha_inicio),
        fecha_fin: iso(taller.fecha_fin), modalidad: taller.modalidad, cupo_maximo: taller.cupo_maximo,
        estado: taller.estado }
    : { ...VACIO_TALLER })
  const [borrador, setBorrador] = useState('') // keyword typed but not committed yet
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cambiar = campo => event => setDatos(previo => ({ ...previo, [campo]: event.target.value }))

  // Keywords behave like chips: Enter or comma commits, backspace on empty removes the last.
  function agregarPalabra() {
    const palabra = borrador.trim().replace(/,+$/, '').slice(0, 30)
    setBorrador('')
    if (!palabra || datos.palabras_clave.length >= 10) return
    if (datos.palabras_clave.some(guardada => guardada.toLowerCase() === palabra.toLowerCase())) return
    setDatos(previo => ({ ...previo, palabras_clave: [...previo.palabras_clave, palabra] }))
  }

  function quitarPalabra(palabra) {
    setDatos(previo => ({ ...previo, palabras_clave: previo.palabras_clave.filter(guardada => guardada !== palabra) }))
  }

  async function guardar(event) {
    event.preventDefault()
    setGuardando(true)
    setError('')
    const payload = {
      ...datos,
      nombre: datos.nombre.trim(),
      descripcion: (datos.descripcion || '').trim() || null,
      palabras_clave: datos.palabras_clave,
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

  const duracionTexto = duracion(datos.fecha_inicio, datos.fecha_fin)

  return (
    <section className={card + ' max-w-2xl'}>
      <p className={eyebrow}>{taller ? 'EDITAR' : 'CREAR'} · CURSO</p>
      <h2 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
        {taller ? 'Ajusta los datos del curso' : 'Crear un curso nuevo'}
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
        Los cursos son espacios de práctica sin evaluación ni fechas límite: cada participante avanza a su ritmo.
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
            onChange={cambiar('descripcion')} className={input} placeholder="Una frase amable que presente el curso" />
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="taller-palabras">Palabras clave</label>
          <div className="flex gap-2">
            <input id="taller-palabras" maxLength={30} value={borrador}
              onChange={event => setBorrador(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ',') {
                  event.preventDefault() // never submit the course form from here
                  agregarPalabra()
                }
                if (event.key === 'Backspace' && !borrador && datos.palabras_clave.length) {
                  quitarPalabra(datos.palabras_clave[datos.palabras_clave.length - 1])
                }
              }}
              onBlur={agregarPalabra}
              className={input}
              placeholder={datos.palabras_clave.length >= 10 ? 'Máximo 10 palabras clave' : 'Ej. apetito, ansiedad, comida consciente…'} />
            <button type="button" onClick={agregarPalabra} disabled={!borrador.trim()}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-[12px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2] disabled:opacity-50">
              <IconPlus size={15} aria-hidden /> Agregar
            </button>
          </div>
          {datos.palabras_clave.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {datos.palabras_clave.map(palabra => (
                <li key={palabra}>
                  <span className={chip}>
                    {palabra}
                    <button type="button" onClick={() => quitarPalabra(palabra)}
                      aria-label={`Quitar la palabra clave ${palabra}`}
                      className="grid size-4 place-items-center rounded-full hover:bg-white/70">
                      <IconX size={12} aria-hidden />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <small className="mt-1.5 block text-[11px] leading-relaxed text-[#766C72]">
            Añade palabras clave con Enter o coma ({datos.palabras_clave.length}/10): las verá la paciente junto a
            la descripción como apoyo al tema del curso.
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
        <div className="-mt-2 sm:col-span-2 text-[11px] text-[#766C72]">
          {duracionTexto
            ? <>Duración del curso: <span className="font-semibold text-[#617223]">{duracionTexto}</span></>
            : 'Define inicio y cierre para ver la duración del curso.'}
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
            Los cursos en borrador solo los ves tú; los publicados aparecen en el catálogo de las pacientes.
          </small>
        </div>
        {error && <p role="alert" className={errorClass + ' sm:col-span-2'}>{error}</p>}
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-4">
          <button type="submit" className={primary} disabled={guardando}>
            {guardando ? 'Guardando…' : `Guardar ${taller ? 'cambios' : 'curso'}`}
          </button>
          <button type="button" className={ghost} onClick={onCancel}>Cancelar</button>
        </div>
      </form>
    </section>
  )
}
