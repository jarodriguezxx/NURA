import { useEffect, useRef, useState } from 'react'
import { IconArrowUpRight, IconBrandFacebook, IconChevronLeft, IconChevronRight, IconPin, IconPinnedOff, IconRefresh } from '@tabler/icons-react'
import { listFacebookPins, listFacebookPosts, setFacebookPin } from '../../services/comunidad.js'
import { card, ghost, pill } from '../ui.js'

function PostCard({ post, canManage, saving, full, onPin }) {
  return (
    <article className={card + ' flex min-w-0 flex-col overflow-hidden !p-0'}>
      <div className="flex items-center justify-between gap-2 px-5 pt-5">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-heading">
          <IconBrandFacebook size={18} aria-hidden /> NURA
        </span>
        {post.pinned && <span className={pill + ' community-pill gap-1'}><IconPin size={13} aria-hidden /> Fijada</span>}
      </div>
      {post.created_time && <time dateTime={post.created_time} className="mt-1 block px-5 text-xs text-muted">
        {new Date(post.created_time).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
      </time>}
      {post.full_picture ? (
        <img src={post.full_picture} alt="Imagen de la publicación de NURA en Facebook" loading="lazy" referrerPolicy="no-referrer"
          className="community-subtle mt-4 aspect-[4/3] w-full object-cover" />
      ) : (
        <div aria-hidden="true" className="community-subtle mt-4 grid aspect-[4/3] place-items-center text-muted">
          <IconBrandFacebook size={54} stroke={1} />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <p className="whitespace-pre-line break-words text-sm leading-6 text-ink">{post.message || 'Nueva publicación de NURA.'}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
          {post.permalink_url && <a href={post.permalink_url} target="_blank" rel="noopener noreferrer"
            className="community-link inline-flex min-h-10 items-center gap-1 text-sm font-semibold underline">
            Ver en Facebook <IconArrowUpRight size={16} aria-hidden /><span className="sr-only"> (abre en otra pestaña)</span>
          </a>}
          {canManage && <button type="button" disabled={Boolean(saving) || (!post.pinned && full)}
            aria-label={(post.pinned ? 'Desfijar ' : 'Fijar ') + 'publicación ' + post.id}
            title={!post.pinned && full ? 'Desfija una publicación antes de añadir otra.' : undefined}
            onClick={() => onPin(post.id, !post.pinned)}
            className={ghost + ' !px-3 !py-2 disabled:cursor-not-allowed disabled:opacity-50'}>
            {post.pinned ? <IconPinnedOff size={16} aria-hidden /> : <IconPin size={16} aria-hidden />}
            {saving === post.id ? 'Guardando…' : post.pinned ? 'Desfijar' : 'Fijar'}
          </button>}
        </div>
      </div>
    </article>
  )
}

export default function FacebookFeed({ token, canManage = false }) {
  const [pages, setPages] = useState([])
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [pins, setPins] = useState([])
  const [pinsError, setPinsError] = useState('')
  const [saving, setSaving] = useState('')
  const [notice, setNotice] = useState('')
  const section = useRef(null)
  const title = useRef(null)
  const generation = useRef(0)
  const busy = useRef(false)
  const writing = useRef(false)
  const currentPage = pages[page]
  const posts = currentPage?.posts || []
  const cursor = currentPage?.next_cursor

  useEffect(() => {
    const current = ++generation.current
    let active = true
    setLoading(true)
    setError('')
    setMoreError('')
    setLoadingMore(false)
    setPages([])
    setPage(0)
    busy.current = false
    listFacebookPosts(token)
      .then(data => { if (active) setPages([data]) })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    if (canManage) {
      setPinsError('')
      listFacebookPins(token)
        .then(data => { if (active) setPins(data) })
        .catch(failure => { if (active) setPinsError(failure.message) })
    }
    return () => { active = false; if (generation.current === current) generation.current++ }
  }, [token, attempt, canManage])

  async function navigate(direction) {
    if (loading || busy.current || saving) return
    const target = page + direction
    if (target < 0) return
    function showPage() {
      setPage(target)
      setMoreError('')
      title.current?.focus({ preventScroll: true })
      section.current?.scrollIntoView({ block: 'start' })
    }
    if (pages[target]) { showPage(); return }
    if (!cursor || direction !== 1) return
    const current = generation.current
    busy.current = true
    setLoadingMore(true)
    setMoreError('')
    try {
      const data = await listFacebookPosts(token, cursor)
      if (generation.current !== current) return
      const ids = new Set(pages.flatMap(item => item.posts.map(post => post.id)))
      setPages(previous => [...previous, { posts: data.posts.filter(post => !ids.has(post.id)),
        next_cursor: data.next_cursor === cursor ? null : data.next_cursor }])
      showPage()
    } catch (failure) {
      if (generation.current === current) setMoreError(failure.message)
    } finally {
      if (generation.current === current) { busy.current = false; setLoadingMore(false) }
    }
  }

  async function changePin(postId, pinned) {
    if (writing.current) return
    const current = generation.current
    writing.current = true
    setSaving(postId)
    setNotice('')
    setPinsError('')
    try {
      const data = await setFacebookPin(token, postId, pinned)
      if (generation.current !== current) return
      setPins(data)
      setNotice(pinned ? 'Publicación fijada para toda la comunidad.' : 'Publicación desfijada.')
      setAttempt(value => value + 1)
    } catch (failure) {
      if (generation.current === current) setPinsError(failure.message)
    } finally { writing.current = false; setSaving('') }
  }

  return (
    <section ref={section} aria-labelledby="facebook-feed-title" className="nura-community scroll-mt-24 space-y-5">
      <h2 ref={title} tabIndex={-1} id="facebook-feed-title" className="sr-only">Publicaciones de Facebook</h2>
      <div className="flex justify-end">
        <button type="button" className={ghost} disabled={loading || Boolean(saving)} onClick={() => setAttempt(value => value + 1)}>
          <IconRefresh size={16} aria-hidden /> Actualizar publicaciones
        </button>
      </div>
      {loading && <p role="status" className={card}>Cargando publicaciones de Facebook…</p>}
      {!loading && error && <div className={card}>
        <p role="alert" className="community-error text-sm">{error}</p>
        <button type="button" className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Reintentar</button>
      </div>}
      {!loading && !error && <>
        {posts.length === 0 ? <p role="status" className={card}>No hay publicaciones de Facebook disponibles.</p> : (
          <div className="grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-3" aria-label="Publicaciones de NURA">
            {posts.map(post => <PostCard key={post.id} post={post} canManage={canManage} saving={saving}
              full={pins.length >= 3} onPin={changePin} />)}
          </div>
        )}
        {(pages.length > 1 || cursor) && <nav aria-label="Paginación de Facebook" className="flex flex-wrap items-center justify-center gap-4 py-4">
          <button type="button" className={ghost} disabled={page === 0 || loadingMore || Boolean(saving)} onClick={() => navigate(-1)}>
            <IconChevronLeft size={18} aria-hidden /> Anterior
          </button>
          <span role="status" className="text-sm text-muted">{loadingMore ? 'Cargando página…' : `Página ${page + 1}`}</span>
          <button type="button" className={ghost} disabled={(!cursor && !pages[page + 1]) || loadingMore || Boolean(saving)} onClick={() => navigate(1)}>
            Siguiente <IconChevronRight size={18} aria-hidden />
          </button>
        </nav>}
        {moreError && <p role="alert" className="community-error text-center text-sm">{moreError} Puedes reintentar con Siguiente o actualizar las publicaciones.</p>}
        {posts.length > 0 && !cursor && <p className="text-center text-xs text-muted">No hay más publicaciones disponibles.</p>}
      </>}
      {canManage && <aside className={card} aria-label="Administrar publicaciones fijadas">
        <h3 className="font-semibold text-heading">Publicaciones fijadas · {pins.length}/3</h3>
        <p className="mt-2 text-xs leading-5 text-muted">La selección se guarda para todas las personas. Puedes desfijar por identificador aunque Facebook no esté disponible.</p>
        {pins.length > 0 && <ul className="mt-3 flex flex-wrap gap-3">{pins.map(pin => (
          <li key={pin.post_id} className="community-subtle flex min-w-0 flex-wrap items-center gap-2 rounded-xl px-3 py-2">
            <span className="break-all text-xs text-heading">{pin.posicion}. {pin.post_id}</span>
            <button type="button" className="community-link min-h-10 text-xs font-semibold underline" disabled={Boolean(saving)}
              aria-label={'Quitar fijada ' + pin.post_id} onClick={() => changePin(pin.post_id, false)}>Desfijar</button>
          </li>
        ))}</ul>}
        {pinsError && <p role="alert" className="community-error mt-3 text-sm">{pinsError}</p>}
        {notice && <p role="status" className="community-success mt-3 text-sm">{notice}</p>}
      </aside>}
      <p className="text-xs leading-5 text-muted">Solo lectura. No compartimos tu Foro ni datos de NURA con Facebook. Las imágenes se cargan desde los servidores de Meta.</p>
    </section>
  )
}
