import { useState } from 'react'
import {
  IconArrowLeft,
  IconCheck,
  IconChevronLeft,
  IconFlag,
  IconHeart,
  IconLock,
  IconMessageCircle,
  IconPencil,
  IconSendOff,
  IconStar,
} from '@tabler/icons-react'
import { COHORTE, TESTIMONIOS_PUBLICADOS } from './comunidadModel.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-4 py-3.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E] focus:ring-4 focus:ring-[#EEE3EB]'
const label = 'mb-2 block text-sm font-semibold text-[#40373C]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const etiquetas = ['Reflexión', 'Logro compartido', 'Busca apoyo', 'Acompañamiento', 'Del taller']

function CabeceraAutor({ publication }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#ECEFDF] text-[12px] font-bold text-[#617223]" aria-hidden="true">
          {publication.initials.join('')}
        </span>
        <div>
          <strong className="text-sm font-semibold text-[#40373C]">{publication.autor}</strong>
          <small className="block text-[11px] text-[#766C72]">{publication.cuando}</small>
        </div>
      </div>
      <span className={publication.etiqueta === 'Busca apoyo' ? pillLavanda : pill}>{publication.etiqueta}</span>
    </div>
  )
}

function Acciones({ publication, onApoyar, onDetalle }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#ECE4E7] pt-3">
      <button type="button" onClick={onApoyar} aria-pressed={publication.apoyado}
        className={'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition ' +
          (publication.apoyado ? 'border-[#7A426E] bg-[#F5EDF3] text-[#581E4B]' : 'border-[#ECE4E7] text-[#766C72] hover:border-[#7A426E]')}>
        <IconHeart size={16} aria-hidden /> {publication.apoyos}{publication.apoyado ? ' · Tú también' : ' · Apoyar'}
      </button>
      <button type="button" onClick={onDetalle}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#ECE4E7] px-3 text-[12px] font-semibold text-[#766C72] hover:border-[#7A426E]">
        <IconMessageCircle size={16} aria-hidden /> {publication.comentarios.length} {publication.comentarios.length === 1 ? 'comentario' : 'comentarios'}
      </button>
      <button type="button" disabled title="Solo diseño: el reporte de publicaciones llegará con el backend"
        className="ml-auto inline-flex cursor-not-allowed items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-[#827780] opacity-60">
        <IconFlag size={15} aria-hidden /> Reportar
      </button>
    </div>
  )
}

export default function CommunityFeed({ publications, onChange, author }) {
  const [view, setView] = useState('muro')
  const [selectedId, setSelectedId] = useState(null)
  const [editedId, setEditedId] = useState(null)
  const [aviso, setAviso] = useState('')
  const [form, setForm] = useState({ texto: '', etiqueta: '' })
  const [comment, setComment] = useState('')
  const [testimonio, setTestimonio] = useState('')

  const seleccionada = publications.find(publication => publication.id === selectedId)
  const editada = publications.find(publication => publication.id === editedId)

  function actualizar(id, cambios) {
    onChange(publications.map(publication => publication.id === id ? { ...publication, ...cambios } : publication))
  }

  function apoyar(id) {
    const publication = publications.find(item => item.id === id)
    actualizar(id, { apoyado: !publication.apoyado, apoyos: publication.apoyos + (publication.apoyado ? -1 : 1) })
  }

  function abrirCrear() {
    setForm({ texto: '', etiqueta: '' })
    setEditedId(null)
    setAviso('')
    setView('crear')
  }

  function abrirEditar(publication) {
    setForm({ texto: publication.texto, etiqueta: publication.etiqueta })
    setEditedId(publication.id)
    setAviso('')
    setView('crear')
  }

  function publicar(event) {
    event.preventDefault()
    const texto = form.texto.trim()
    if (texto.length < 3 || !form.etiqueta) return
    if (editada) {
      onChange(publications.map(publication => publication.id === editada.id ? { ...publication, texto, etiqueta: form.etiqueta } : publication))
      setSelectedId(editada.id)
      setAviso('Tu publicación se actualizó en el muro de la cohorte (ejemplo local).')
    } else {
      const nueva = {
        id: crypto.randomUUID(),
        autor: author.nombre,
        initials: author.nombre.split(/\s+/).slice(0, 2).map(word => word[0]).map(word => word.toUpperCase()),
        cuando: 'Hoy · apenas',
        etiqueta: form.etiqueta,
        texto,
        apoyos: 0,
        apoyado: false,
        comentarios: [],
      }
      onChange([nueva, ...publications])
      setSelectedId(nueva.id)
      setAviso('Tu publicación se compartió con tu cohorte (ejemplo local).')
    }
    setView('muro')
  }

  function comentar() {
    const texto = comment.trim()
    if (texto.length < 2) return
    const comentarios = [...seleccionada.comentarios, { autor: author.aliasReferido || author.nombre, cuando: 'Hoy · apenas', texto }]
    actualizar(seleccionada.id, { comentarios })
    setComment('')
    setAviso('Tu comentario se agregó (ejemplo local).')
  }

  if (view === 'crear') {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setView('muro')} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver al muro
        </button>
        <section className={card + ' max-w-2xl'}>
          <p className={eyebrow}>{editada ? 'EDITAR PUBLICACIÓN' : 'NUEVA PUBLICACIÓN'}</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">{editada ? 'Ajusta tu reflexión' : 'Comparte con tu cohorte'}</h2>
          <p className="mt-2 text-sm text-[#766C72]">Escribe lo que quieras compartir, con la confianza del muro privado de {COHORTE.nombre}.</p>
          <form onSubmit={publicar} className="mt-5">
            <label className={label} htmlFor="community-tag">Etiqueta</label>
            <select id="community-tag" value={form.etiqueta} onChange={event => setForm(previous => ({ ...previous, etiqueta: event.target.value }))} className={input}>
              <option value="" disabled>Elige una etiqueta</option>
              {etiquetas.map(etiqueta => <option key={etiqueta}>{etiqueta}</option>)}
            </select>
            <label className={label + ' mt-5'} htmlFor="community-text">Tu palabra</label>
            <textarea id="community-text" rows={6} maxLength={1200} value={form.texto}
              onChange={event => setForm(previous => ({ ...previous, texto: event.target.value }))}
              placeholder="Escribe con libertad lo que quieras soltar. Este espacio es seguro." className={input} />
            <p className="mt-2 text-xs text-[#827780]">Solo tu cohorte puede leerlo. Recuerda cuidar tu propia y ajena información clínica.</p>
            {form.texto.length < 3 && <p className="mt-4 text-xs font-semibold text-[#A02C41]">Escribe al menos tres letras para compartir.</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="submit" className={primary} disabled={form.texto.trim().length < 3 || !form.etiqueta}>
                <IconSendOff size={18} aria-hidden /> {editada ? 'Guardar cambios' : 'Compartir en el muro'}
              </button>
              <button type="button" className={ghost} onClick={() => setView('muro')}>Cancelar</button>
            </div>
          </form>
        </section>
      </div>
    )
  }

  if (view === 'detalle' && seleccionada) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setView('muro')} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver al muro
        </button>
        {aviso && <p role="status" className="rounded-[12px] bg-[#EEF3E9] px-4 py-3 text-sm font-semibold text-[#3E623A]">{aviso}</p>}
        <section className={card}>
          <CabeceraAutor publication={seleccionada} />
          <p className="mt-4 text-[15px] leading-relaxed text-[#40373C]">{seleccionada.texto}</p>
          <Acciones publication={seleccionada} onApoyar={() => apoyar(seleccionada.id)} onDetalle={() => undefined} />
          {seleccionada.autor === author.nombre && (
            <button type="button" onClick={() => abrirEditar(seleccionada)} className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#581E4B] hover:underline">
              <IconPencil size={15} aria-hidden /> Editar mi publicación
            </button>
          )}
        </section>

        <section className={card + ' max-w-2xl'} aria-label="Comentarios">
          <h3 className="font-serif text-lg font-semibold text-[#581E4B]">La conversación</h3>
          {seleccionada.comentarios.length ? (
            <ul className="mt-4 space-y-4">
              {seleccionada.comentarios.map((comentario, index) => (
                <li key={index} className="rounded-[14px] bg-[#FCFAF2] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[13px] text-[#40373C]">{comentario.autor}</strong>
                    <small className="text-[11px] text-[#766C72]">{comentario.cuando}</small>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#5B696E]">{comentario.texto}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-[#766C72]">Aún no hay comentarios. Tu palabra puede acompañar.</p>}
          <div className="mt-5">
            <label className={label} htmlFor="community-comment">Escribe tu comentario</label>
            <textarea id="community-comment" rows={3} maxLength={600} value={comment} onChange={event => setComment(event.target.value)}
              placeholder="Con amabilidad, lo que tú también sientes." className={input} />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={comentar} disabled={comment.trim().length < 2}
                className={primary + ' disabled:cursor-not-allowed disabled:opacity-60'}>
                Enviar comentario
              </button>
              <small className="text-[11px] text-[#766C72]">Comentario de ejemplo: no se guarda al cerrar sesión.</small>
            </div>
          </div>
          <button type="button" disabled title="Solo diseño: el reporte de comentarios llegará con el backend"
            className="mt-4 inline-flex cursor-not-allowed items-center gap-1.5 text-[12px] font-semibold text-[#827780] opacity-60">
            <IconFlag size={15} aria-hidden /> Reportar un comentario · Próximamente
          </button>
        </section>
      </div>
    )
  }

  if (view === 'testimonios') {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setView('muro')} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          <IconChevronLeft size={18} aria-hidden /> Volver al muro
        </button>
        <section className={banner}>
          <p className={eyebrow}>Historias que inspiran</p>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Testimonios de la comunidad</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
            Palabras de quienes ya pasaron por el programa. Las especialistas las revisan con cariño antes de publicarlas.
          </p>
        </section>
        {aviso && <p role="status" className="rounded-[12px] bg-[#EEF3E9] px-4 py-3 text-sm font-semibold text-[#3E623A]">{aviso}</p>}
        <div className="grid gap-5 lg:grid-cols-2">
          {TESTIMONIOS_PUBLICADOS.map(testimonioPublico => (
            <article key={testimonioPublico.id} className={card}>
              <span className={pill}><IconStar size={14} aria-hidden /> Historia publicada</span>
              <p className="mt-4 text-sm leading-relaxed text-[#40373C]">“{testimonioPublico.texto}”</p>
              <small className="mt-3 block text-[11px] text-[#766C72]">{testimonioPublico.autor}</small>
            </article>
          ))}
        </div>
        <section className={card + ' max-w-2xl'}>
          <h3 className="font-serif text-xl font-semibold text-[#581E4B]">¿Te gustaría compartir tu historia?</h3>
          <p className="mt-2 text-sm text-[#766C72]">Tu experiencia puede acompañar a otra persona. Se envía a revisión y las especialistas la leen antes de publicar.</p>
          <form className="mt-4" onSubmit={event => { event.preventDefault(); setTestimonio(''); setAviso('Tu testimonio se envió de ejemplo: pasará a revisión antes de publicarse.') }}>
            <label className={label} htmlFor="community-testimony">Tu testimonio</label>
            <textarea id="community-testimony" rows={5} maxLength={900} value={testimonio}
              onChange={event => setTestimonio(event.target.value)}
              placeholder="Escribe lo que viviste y lo que te gustaría decirle a quien apenas empieza." className={input} />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={testimonio.trim().length < 20} className={primary + ' disabled:cursor-not-allowed disabled:opacity-60'}>
                <IconCheck size={18} aria-hidden /> Enviar para revisión
              </button>
              <small className="text-[11px] text-[#766C72]">Envío de ejemplo: la revisión llega con el backend.</small>
            </div>
          </form>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {aviso && <p role="status" className="rounded-[12px] bg-[#EEF3E9] px-4 py-3 text-sm font-semibold text-[#3E623A]">{aviso}</p>}
      <section className={banner}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className={eyebrow}>Muro de mi cohorte</p>
          <span className={pill}><IconLock size={14} aria-hidden /> Espacio privado, sin juicios</span>
        </div>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Comunidad {COHORTE.nombre}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Un muro de acompañamiento entre tus {COHORTE.integrantes} compañeras del programa de {COHORTE.totalSemanas} semanas: espacio seguro, sin juicios, cero conteos.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className={pill}>Semana {COHORTE.semana} de {COHORTE.totalSemanas}</span>
          <span className={pill}>{COHORTE.integrantes} integrantes</span>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={abrirCrear} className={primary}>
          <IconPencil size={18} aria-hidden /> Escribir en el muro
        </button>
        <button type="button" onClick={() => { setAviso(''); setView('testimonios') }} className={ghost}>
          <IconStar size={18} aria-hidden /> Testimonios
        </button>
        <small className="text-[11px] text-[#766C72]">Muro de la cohorte activa: verás esta conversación que históricamente aparece como parte exclusiva del programa.</small>
      </div>

      <div className="space-y-5">
        {publications.map(publication => (
          <article key={publication.id} className={card}>
            <button type="button" onClick={() => { setSelectedId(publication.id); setAviso(''); setComment(''); setView('detalle') }}
              className="w-full text-left">
              <CabeceraAutor publication={publication} />
              <p className="mt-4 text-[15px] leading-relaxed text-[#40373C]">{publication.texto}</p>
            </button>
            <Acciones publication={publication} onApoyar={() => apoyar(publication.id)}
              onDetalle={() => { setSelectedId(publication.id); setAviso(''); setComment(''); setView('detalle') }} />
          </article>
        ))}
      </div>
      <p className="text-center text-xs leading-relaxed text-[#766C72]">
        Muro de ejemplo: las publicaciones y comentarios se mantienen mientras navegas tu cuenta y se reinician al cerrar sesión o recargar.
      </p>
    </div>
  )
}
