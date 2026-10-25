import { useState } from 'react'
import {
  IconCheck,
  IconLeaf,
  IconPencil,
  IconPlus,
  IconSchool,
  IconUsersGroup,
} from '@tabler/icons-react'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillBorrador = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const buttonTab = 'inline-flex min-h-[44px] items-center rounded-[12px] px-4 text-[13px] font-semibold'
const checkRow = 'flex items-start gap-2 rounded-[12px] bg-[#FCFAF2] px-3 py-2 text-[12px] text-[#40373C]'

const VACIO_EVENTO = { tipo: 'Taller en vivo', titulo: '', fecha: '', hora: '18:00', duracion: '50 minutos', modalidad: 'En línea', cupo: 10 }

function EstadoChip({ estado }) {
  const clase = estado === 'Publicado' || estado === 'Activa' ? pill : estado === 'Desactivado' || estado === 'Cerrando' ? pillBorrador : pillLavanda
  return <span className={clase}>{estado}</span>
}

export default function AdminProgramas({ eventos, onEventos, cohortes, onCohortes, cursos, onCursos }) {
  const [tab, setTab] = useState('Cohortes y cursos')
  const [form, setForm] = useState(null) // { kind: 'cohorte' | 'curso' | 'evento', index, data }
  const avisoReadOnly = 'Vista de diseño: al guardar se actualiza la lista de esta sesión; el backend y la base de datos harán el cambio real.'

  function abrirFormulario(kind, index = -1) {
    if (kind === 'evento') setForm({ kind, index, data: index === -1 ? { ...VACIO_EVENTO } : { ...eventos[index] } })
    if (kind === 'cohorte') setForm({ kind, index, data: index === -1
      ? { nombre: '', integrantes: 8, cupo: 10, semana: 1, totalSemanas: 4, estado: 'Inscripción', cursos: [] }
      : { ...cohortes[index], cursos: [...cohortes[index].cursos] } })
    if (kind === 'curso') setForm({ kind, index, data: index === -1
      ? { titulo: '', descripcion: '', lecciones: 5, estado: 'Borrador', cohortes: [] }
      : { ...cursos[index], cohortes: [...cursos[index].cohortes] } })
  }

  function guardar(event) {
    event.preventDefault()
    const { kind, index, data } = form
    if (kind === 'evento') {
      onEventos(index === -1 ? [...eventos, { id: crypto.randomUUID(), ...data }] : eventos.map((item, i) => i === index ? { ...item, ...data } : item))
    } else if (kind === 'cohorte') {
      onCohortes(index === -1 ? [...cohortes, { id: crypto.randomUUID(), ...data }] : cohortes.map((item, i) => i === index ? { ...item, ...data } : item))
    } else {
      onCursos(index === -1 ? [...cursos, { id: crypto.randomUUID(), ...data }] : cursos.map((item, i) => i === index ? { ...item, ...data } : item))
    }
    setForm(null)
  }

  function alternar(campo, id) {
    setForm(previo => {
      const lista = previo.data[campo].includes(id)
        ? previo.data[campo].filter(item => item !== id)
        : [...previo.data[campo], id]
      return { ...previo, data: { ...previo.data, [campo]: lista } }
    })
  }

  function CampoCheck({ campo, opciones }) {
    return (
      <fieldset className="sm:col-span-2">
        <legend className={label + ' mb-2'}>{campo === 'cursos' ? 'Cursos integrados a la cohorte' : 'Cohortes que usan este curso'}</legend>
        <div className={'grid gap-2 ' + (campo === 'cursos' ? 'sm:grid-cols-2' : '')}>
          {opciones.map(opcion => (
            <label key={opcion.id} className={checkRow}>
              <input type="checkbox" checked={form.data[campo].includes(opcion.id)}
                onChange={() => alternar(campo, opcion.id)} />
              <span><strong className="font-semibold">{opcion.titulo || opcion.nombre}</strong>{' '}
                <small className="text-[#766C72]">{opcion.estado}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
    )
  }

  if (form) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setForm(null)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          ← Volver sin guardar
        </button>
        <section className={card + ' max-w-2xl'}>
          <p className={eyebrow}>{form.index === -1 ? 'CREAR' : 'EDITAR'} · {form.kind === 'evento' ? 'EVENTO' : form.kind === 'cohorte' ? 'COHORTE' : 'CURSO'}</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">
            {form.index === -1 ? (form.kind === 'evento' ? 'Crear un evento' : form.kind === 'cohorte' ? 'Crear una cohorte con sus cursos' : 'Crear un curso para tus cohoras') : 'Ajusta con calma'}
          </h2>
          <form onSubmit={guardar} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="admin-titulo">Título</label>
              <input id="admin-titulo" required minLength={3} value={form.data.titulo} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, titulo: event.target.value } }))} className={input} placeholder={form.kind === 'curso' ? 'Ej. Alimentación consciente' : 'Ej. Taller de señales de hambre'} />
            </div>

            {form.kind === 'cohorte' && <>
              <div>
                <label className={label} htmlFor="admin-integrantes">Integrantes actuales</label>
                <input id="admin-integrantes" type="number" min="0" max={form.data.cupo} value={form.data.integrantes} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, integrantes: Number(event.target.value) } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-cupo">Cupo (8 a 10 sugerido)</label>
                <input id="admin-cupo" type="number" min="1" max="20" value={form.data.cupo} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, cupo: Number(event.target.value) } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-semana">Semana actual</label>
                <input id="admin-semana" type="number" min="1" max={form.data.totalSemanas} value={form.data.semana} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, semana: Number(event.target.value) } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-estado-cohorte">Estado</label>
                <select id="admin-estado-cohorte" value={form.data.estado} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, estado: event.target.value } }))} className={input}>
                  <option>Inscripción</option><option>Activa</option><option>Cerrando</option>
                </select>
              </div>
              <CampoCheck campo="cursos" opciones={cursos} />
            </>}

            {form.kind === 'curso' && <>
              <div>
                <label className={label} htmlFor="admin-lecciones">Lecciones</label>
                <input id="admin-lecciones" type="number" min="1" max="20" value={form.data.lecciones} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, lecciones: Number(event.target.value) } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-estado-curso">Estado de publicación</label>
                <select id="admin-estado-curso" value={form.data.estado} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, estado: event.target.value } }))} className={input}>
                  <option>Borrador</option><option>Publicado</option><option>Desactivado</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={label} htmlFor="admin-descripcion">Descripción</label>
                <input id="admin-descripcion" value={form.data.descripcion} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, descripcion: event.target.value } }))} className={input} placeholder="Una frase amable que presente el curso" />
              </div>
              <CampoCheck campo="cohortes" opciones={cohortes} />
            </>}

            {form.kind === 'evento' && <>
              <div>
                <label className={label} htmlFor="admin-tipo">Tipo</label>
                <select id="admin-tipo" value={form.data.tipo} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, tipo: event.target.value } }))} className={input}>
                  <option>Taller en vivo</option><option>Plática</option><option>Cierre de cohorte</option>
                </select>
              </div>
              <div>
                <label className={label} htmlFor="admin-cupo">Cupo (máx. de la cohorte)</label>
                <input id="admin-cupo" type="number" min={1} max={20} value={form.data.cupo} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, cupo: Number(event.target.value) } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-fecha">Fecha</label>
                <input id="admin-fecha" type="date" required value={form.data.fecha} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, fecha: event.target.value } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-hora">Hora</label>
                <input id="admin-hora" type="time" required value={form.data.hora} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, hora: event.target.value } }))} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="admin-duracion">Duración</label>
                <select id="admin-duracion" value={form.data.duracion} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, duracion: event.target.value } }))} className={input}>
                  <option>45 minutos</option><option>50 minutos</option><option>60 minutos</option>
                </select>
              </div>
              <div>
                <label className={label} htmlFor="admin-modalidad">Modalidad</label>
                <select id="admin-modalidad" value={form.data.modalidad} onChange={event => setForm(previo => ({ ...previo, data: { ...previo.data, modalidad: event.target.value } }))} className={input}>
                  <option>En línea</option><option>Presencial</option><option>En línea y presencial</option>
                </select>
              </div>
            </>}

            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-4">
              <button type="submit" className={primary}><IconCheck size={18} aria-hidden /> Guardar {form.index === -1 ? 'nuevo' : 'cambios'}</button>
              <button type="button" className={ghost} onClick={() => setForm(null)}>Cancelar</button>
            </div>
          </form>
          <p className="mt-4 text-[11px] leading-relaxed text-[#766C72]">{avisoReadOnly}</p>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Gestión del programa</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Cohortes con sus cursos, y sus eventos</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Cada cohorte integra los cursos de su programa. Aquí los eliges y los editas; los eventos en vivo siguen siendo encuentros separados.
        </p>
      </section>

      <nav aria-label="Elementos administrables" className={'flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5'}>
        {['Cohortes y cursos', 'Eventos'].map(nombre => (
          <button key={nombre} type="button" aria-pressed={tab === nombre}
            onClick={() => setTab(nombre)}
            className={buttonTab + ' ' + (tab === nombre ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {nombre}
          </button>
        ))}
      </nav>

      {tab === 'Cohortes y cursos' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-serif text-2xl font-semibold text-[#581E4B]">Mis cohoras</h3>
            <button type="button" className={primary} onClick={() => abrirFormulario('cohorte')}><IconPlus size={18} aria-hidden /> Crear cohorte</button>
          </div>
          <div className={'grid gap-5 ' + (cohortes.length > 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3')}>
            {cohortes.map((cohorteItem, index) => (
              <article key={cohorteItem.id} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={pill}><IconUsersGroup size={14} aria-hidden /> Cohorte</span>
                  <EstadoChip estado={cohorteItem.estado} />
                </div>
                <h4 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{cohorteItem.nombre}</h4>
                <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
                  <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{cohorteItem.integrantes}/{cohorteItem.cupo} integrantes</li>
                  <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">Semana {cohorteItem.semana} de {cohorteItem.totalSemanas}</li>
                </ul>
                <p className={eyebrow + ' mt-4'}>CURSOS DE ESTA COHORTE</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {cohorteItem.cursos.map(id => {
                    const cursoAsignado = cursos.find(curso => curso.id === id)
                    return cursoAsignado ? <span key={id} className="rounded-full bg-[#ECEFDF] px-3 py-1 text-[11px] font-medium text-[#53651C]">{cursoAsignado.titulo}</span> : null
                  })}
                  {!cohorteItem.cursos.length && <span className="text-[12px] text-[#766C72]">Aún sin cursos; los asignas al editarla.</span>}
                </div>
                <button type="button" onClick={() => abrirFormulario('cohorte', index)} className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline">
                  <IconPencil size={15} aria-hidden /> Editar cohorte y sus cursos
                </button>
              </article>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE4E7] pt-6">
            <h3 className="font-serif text-2xl font-semibold text-[#581E4B]">Catálogo de cursos compartido</h3>
            <button type="button" className={primary} onClick={() => abrirFormulario('curso')}><IconPlus size={18} aria-hidden /> Crear curso</button>
          </div>
          <div className={'grid gap-5 ' + (cursos.length > 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3')}>
            {cursos.map((cursoItem, index) => (
              <article key={cursoItem.id} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={pill}><IconSchool size={14} aria-hidden /> Curso</span>
                  <EstadoChip estado={cursoItem.estado} />
                </div>
                <h4 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{cursoItem.titulo}</h4>
                <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">{cursoItem.descripcion}</p>
                <p className={eyebrow + ' mt-4'}>COHORTES QUE LO USAN</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {cursoItem.cohortes.map(id => {
                    const cohorteCurso = cohortes.find(cohorteItem => cohorteItem.id === id)
                    return cohorteCurso ? <span key={id} className={pillLavanda}>{cohorteCurso.nombre}</span> : null
                  })}
                  {!cursoItem.cohortes.length && <span className="text-[12px] text-[#766C72]">Sin cohoras asignadas aún.</span>}
                </div>
                <button type="button" onClick={() => abrirFormulario('curso', index)} className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline">
                  <IconPencil size={15} aria-hidden /> Editar curso y sus cohoras
                </button>
              </article>
            ))}
          </div>
          <p className="text-center text-[11px] leading-relaxed text-[#766C72]">
            Cohorte y curso comparten registro: el curso vive dentro del programa de cada cohorte, y una cohorte puede tener varios. Un curso puede servir a varias cohoras sin conflicto.
          </p>
          <p className="text-center text-[11px] leading-relaxed text-[#766C72]">{avisoReadOnly}</p>
        </>
      ) : (
        <>
          <button type="button" className={primary} onClick={() => abrirFormulario('evento')}><IconPlus size={18} aria-hidden /> Crear evento</button>
          <div className="grid gap-5 lg:grid-cols-3">
            {eventos.map((item, index) => (
              <article key={item.id} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={pill}><IconLeaf size={14} aria-hidden /> {item.tipo}</span>
                  <span className={pillLavanda}>{item.cohorte || 'Cohorte sin asignar'}</span>
                </div>
                <h4 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{item.titulo}</h4>
                <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
                  <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{item.fecha} · {item.hora}</li>
                  <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{item.duracion}</li>
                  <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">{item.modalidad}</li>
                  <li className="rounded-full bg-[#FCFAF2] border border-[#ECE4E7] px-3 py-1">Cupo {item.cupo}</li>
                </ul>
                <button type="button" onClick={() => abrirFormulario('evento', index)} className="mt-4 inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline">
                  <IconPencil size={15} aria-hidden /> Editar evento
                </button>
              </article>
            ))}
          </div>
          <p className="text-center text-[11px] leading-relaxed text-[#766C72]">
            Eventos por cohorte (RF-11 en diseño): la lista real y su cupo se sincronizan con el backend. {avisoReadOnly}
          </p>
        </>
      )}
    </div>
  )
}
