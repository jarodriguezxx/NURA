import { useEffect, useRef, useState } from 'react'
import { IconArrowLeft, IconHeart, IconMessageCircle, IconPencil } from '@tabler/icons-react'
import { listForumPosts, listForumTags, saveForumPost, listForumComments, sendForumComment, setForumSupport } from '../../services/foro.js'
import { card, pill, input, label, primary, ghost } from '../ui.js'
import Reportar from './Reportar.jsx'
import ModerateContent from './ModerationActions.jsx'

const fecha = value => new Date(value).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const disabled = ' disabled:cursor-not-allowed disabled:opacity-60'

function RevisionState({ state }) {
  if (state === 'Visible') return null
  return <p className="mt-3 text-xs font-semibold text-[#581E4B]">{state === 'Pendiente'
    ? 'Pendiente de revisión · Visible solo para su autor y la nutrióloga.'
    : 'Contenido no aprobado · El motivo se envió en privado a su autor.'}</p>
}

function Autor({ post }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <div><strong className="text-sm text-[#40373C]">{post.autor}</strong>
      <time dateTime={post.creada_en} className="block text-xs text-[#766C72]">{fecha(post.creada_en)}</time>
    </div>
    {post.etiqueta && <span className={pill}>{post.etiqueta}</span>}
  </div>
}

export default function Foro({ token, canModerate = false }) {
  const [posts, setPosts] = useState([])
  const [tags, setTags] = useState([])
  const [tagsLoading, setTagsLoading] = useState(true)
  const [tagsError, setTagsError] = useState('')
  const [filterTag, setFilterTag] = useState('')
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [view, setView] = useState('lista')
  const [selectedId, setSelectedId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({ texto: '', etiqueta: '' })
  const [comment, setComment] = useState('')
  const [comments, setComments] = useState([])
  const [commentCursor, setCommentCursor] = useState(null)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState('')
  const [commentAttempt, setCommentAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const selected = posts.find(post => post.id === selectedId)

  useEffect(() => {
    let active = true
    setTagsLoading(true)
    setTagsError('')
    listForumTags(token).then(data => { if (active) setTags(data) })
      .catch(failure => { if (active) setTagsError(failure.message) })
      .finally(() => { if (active) setTagsLoading(false) })
    return () => { active = false }
  }, [token, attempt])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setPosts([])
    setCursor(null)
    listForumPosts(token, null, filterTag)
      .then(data => { if (active) { setPosts(data.publicaciones); setCursor(data.siguiente) } })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, attempt, filterTag])

  useEffect(() => {
    if (view !== 'detalle' || !selectedId) return
    let active = true
    setComments([])
    setCommentCursor(null)
    setCommentsLoading(true)
    setCommentsError('')
    listForumComments(token, selectedId)
      .then(data => { if (active) { setComments(data.comentarios); setCommentCursor(data.siguiente) } })
      .catch(failure => { if (active) setCommentsError(failure.message) })
      .finally(() => { if (active) setCommentsLoading(false) })
    return () => { active = false }
  }, [token, selectedId, view, commentAttempt])

  function replace(post) {
    setPosts(previous => previous.map(item => item.id === post.id ? post : item))
  }

  async function action(work) {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try { await work() }
    catch (failure) { setError(failure.message) }
    finally { writing.current = false; setBusy(false) }
  }

  function open(post) {
    setSelectedId(post.id)
    setComment('')
    setNotice('')
    setError('')
    setView('detalle')
  }

  function compose(post) {
    setEditingId(post?.id || null)
    setForm(post ? { texto: post.texto, etiqueta: post.etiqueta || '' } : { texto: '', etiqueta: '' })
    setNotice('')
    setError('')
    setView('crear')
  }

  async function publish(event) {
    event.preventDefault()
    await action(async () => {
      await saveForumPost(token, form, editingId)
      setAttempt(value => value + 1)
      setView('lista')
      setNotice(editingId ? 'Tu publicación se actualizó y volvió a revisión.' : 'Tu publicación se envió a revisión. Será visible cuando la nutrióloga la apruebe.')
    })
  }

  function support(post) {
    return action(async () => { replace(await setForumSupport(token, post.id, !post.apoyado)) })
  }

  function more() {
    return action(async () => {
      const data = await listForumPosts(token, cursor, filterTag)
      setPosts(previous => [...previous, ...data.publicaciones.filter(post => !previous.some(item => item.id === post.id))])
      setCursor(data.siguiente)
    })
  }

  function moreComments() {
    return action(async () => {
      const data = await listForumComments(token, selectedId, commentCursor)
      setComments(previous => [...previous, ...data.comentarios.filter(item => !previous.some(old => old.id === item.id))])
      setCommentCursor(data.siguiente)
    })
  }

  function sendComment() {
    return action(async () => {
      await sendForumComment(token, selectedId, comment)
      setComment('')
      setCommentAttempt(value => value + 1)
      setNotice('Tu comentario se envió a revisión. Será visible cuando la nutrióloga lo apruebe.')
    })
  }

  function actions(post, detail = false) {
    return <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-3">
      {post.estado === 'Visible' && <button type="button" aria-pressed={post.apoyado} disabled={busy} onClick={() => support(post)} className={ghost + disabled}>
        <IconHeart size={16} aria-hidden /> {post.apoyos} · {post.apoyado ? 'Quitar apoyo' : 'Apoyar'}
      </button>}
      {post.estado === 'Visible' && !detail && <button type="button" disabled={busy} className={ghost + disabled} onClick={() => open(post)}>
        <IconMessageCircle size={16} aria-hidden /> {post.total_comentarios} comentarios
      </button>}
      {post.propia && <button type="button" disabled={busy} onClick={() => compose(post)} className={ghost + disabled}>
        <IconPencil size={15} aria-hidden /> Editar mi publicación
      </button>}
    </div>
  }

  function moderation(type, id, state) {
    return <>
      {state === 'Visible' && <Reportar token={token} type={type} id={id} />}
      {canModerate && <ModerateContent token={token} type={type} id={id} onChanged={saved => {
        if (type === 'publicacion') {
          setAttempt(value => value + 1)
          setView('lista')
          setNotice(saved.estado === 'Visible' ? 'Publicación visible en el Foro.' : 'Decisión guardada. Puedes revisarla en Moderación.')
        } else if (type === 'comentario') {
          setCommentAttempt(value => value + 1)
          setAttempt(value => value + 1)
        }
      }} />}
    </>
  }

  return <section aria-label="Foro" className="space-y-5" aria-busy={busy}>
    <header className="rounded-2xl border border-line bg-soft px-5 py-3">
      <h2 className="text-xl font-semibold text-ink">Foro</h2>
    </header>
    {tagsError && <div className={card}><p role="alert" className="text-sm text-[#A02C41]">No se pudieron cargar las etiquetas: {tagsError}</p>
      <button type="button" className={ghost + ' mt-3'} disabled={busy || tagsLoading} onClick={() => setAttempt(value => value + 1)}>Reintentar etiquetas</button></div>}
    {notice && <p role="status" className="rounded-xl bg-[#EEF3E9] p-4 text-sm text-[#3E623A]">{notice}</p>}
    {error && <div className={card}>
      <p role="alert" className="text-sm text-[#A02C41]">{error}</p>
      {view === 'lista' && <button type="button" disabled={busy || loading} className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Reintentar</button>}
    </div>}
    {view !== 'lista' && <button type="button" disabled={busy} onClick={() => { setView('lista'); setError('') }} className={ghost + disabled}>
      <IconArrowLeft size={18} aria-hidden /> Volver al Foro
    </button>}
    {view === 'crear' && <form onSubmit={publish} className={card + ' max-w-2xl'}>
      <h3 className="font-serif text-xl text-[#581E4B]">{editingId ? 'Editar mi publicación' : 'Nueva publicación'}</h3>
      <label className={label + ' mt-4'} htmlFor="forum-tag">Etiqueta <span className="font-normal">(opcional)</span></label>
      <select disabled={busy || tagsLoading} id="forum-tag" className={input} value={form.etiqueta} onChange={event => setForm(previous => ({ ...previous, etiqueta: event.target.value }))}>
        <option value="">Sin etiqueta</option>{tags.filter(tag => tag.activa).map(tag => <option key={tag.id} value={tag.nombre}>{tag.nombre}</option>)}
        {form.etiqueta && !tags.some(tag => tag.activa && tag.nombre === form.etiqueta) && <option value={form.etiqueta}>{form.etiqueta} (etiqueta anterior)</option>}
      </select>
      <label className={label + ' mt-4'} htmlFor="forum-text">Tu palabra</label>
      <textarea required disabled={busy} id="forum-text" rows={6} minLength={3} maxLength={1200} className={input} value={form.texto}
        onChange={event => setForm(previous => ({ ...previous, texto: event.target.value }))} />
      <button type="submit" disabled={busy || form.texto.trim().length < 3} className={primary + ' mt-5' + disabled}>
        {busy ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Compartir en el Foro'}
      </button>
    </form>}
    {view === 'lista' && <>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy || loading || Boolean(error)} onClick={() => compose()} className={primary + disabled}><IconPencil size={18} aria-hidden /> Escribir en el Foro</button>
        <button type="button" disabled={busy || loading} onClick={() => setAttempt(value => value + 1)} className={ghost + disabled}>Actualizar Foro</button>
      </div>
      <div className="max-w-md">
        <label className={label} htmlFor="forum-filter-tag">Buscar publicaciones por etiqueta</label>
        <select id="forum-filter-tag" className={input} value={filterTag} disabled={busy || tagsLoading} onChange={event => {
          setFilterTag(event.target.value); setSelectedId(null); setNotice('')
        }}>
          <option value="">Todas las etiquetas</option>
          {tags.map(tag => <option key={tag.id} value={tag.nombre}>{tag.nombre}{tag.activa ? '' : ' (etiqueta anterior)'}</option>)}
          {filterTag && !tags.some(tag => tag.nombre === filterTag) && <option value={filterTag}>{filterTag} (etiqueta anterior)</option>}
        </select>
      </div>
      {loading && <p role="status" className={card}>Cargando Foro…</p>}
      {!loading && !error && posts.length === 0 && <p role="status" className={card}>{filterTag ? 'No hay publicaciones disponibles con esta etiqueta.' : 'Todavía no hay publicaciones. Puedes iniciar la conversación.'}</p>}
      {!loading && posts.map(post => post.estado === 'NoDisponible'
        ? <article key={post.id} className={card}><p className="text-sm text-[#766C72]">Publicación no disponible</p></article>
        : <article key={post.id} className={card}>
        <Autor post={post} />
        <RevisionState state={post.estado} />
        <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-[#40373C]">{post.texto}</p>
        {actions(post)}
        {moderation('publicacion', post.id, post.estado)}
      </article>)}
      {!loading && cursor && <button type="button" className={ghost + disabled} disabled={busy} onClick={more}>Ver más publicaciones del Foro</button>}
    </>}
    {view === 'detalle' && selected && <>
      <article className={card}><Autor post={selected} /><p className="mt-4 whitespace-pre-wrap break-words text-sm text-[#40373C]">{selected.texto}</p>{actions(selected, true)}{moderation('publicacion', selected.id, selected.estado)}</article>
      <section className={card + ' max-w-2xl'} aria-label="Comentarios">
        <h3 className="font-serif text-xl text-[#581E4B]">La conversación</h3>
        {commentsLoading && <p role="status" className="mt-3 text-sm">Cargando comentarios…</p>}
        {commentsError && <div><p role="alert" className="mt-3 text-sm text-[#A02C41]">{commentsError}</p><button type="button" className={ghost} onClick={() => setCommentAttempt(value => value + 1)}>Reintentar comentarios</button></div>}
        {!commentsLoading && !commentsError && comments.length === 0 && <p className="mt-3 text-sm text-[#766C72]">Aún no hay comentarios.</p>}
        <ul className="mt-4 space-y-4">{comments.map(item => item.estado === 'NoDisponible'
          ? <li key={item.id} className="rounded-xl bg-[#FCFAF2] p-4"><p className="text-sm text-[#766C72]">Comentario no disponible</p></li>
          : <li key={item.id} className="rounded-xl bg-[#FCFAF2] p-4">
          <Autor post={item} /><p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#40373C]">{item.texto}</p>
          <RevisionState state={item.estado} />
          {moderation('comentario', item.id, item.estado)}
        </li>)}</ul>
        {commentCursor && <button type="button" disabled={busy || commentsLoading} className={ghost + ' mt-4' + disabled} onClick={moreComments}>Ver más comentarios</button>}
        <label className={label + ' mt-5'} htmlFor="forum-comment">Escribe tu comentario</label>
        <textarea id="forum-comment" rows={3} maxLength={600} disabled={busy} className={input} value={comment} onChange={event => setComment(event.target.value)} />
        <button type="button" disabled={busy || comment.trim().length < 2} onClick={sendComment} className={primary + ' mt-3' + disabled}>{busy ? 'Guardando…' : 'Enviar comentario'}</button>
      </section>
    </>}
  </section>
}
