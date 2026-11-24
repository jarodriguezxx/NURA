import { useCallback, useEffect, useRef, useState } from 'react'
import { IconArrowUpRight, IconBrandFacebook, IconPin, IconPinnedOff, IconRefresh } from '@tabler/icons-react'
import { listFacebookPins, listFacebookPosts, setFacebookPin } from '../../services/comunidad.js'
import { banner, card, eyebrow, ghost, pill } from '../ui.js'

function PostCard({ post, canManage, saving, full, onPin }) {
  return (
    <article className={card + ' flex min-w-0 flex-col overflow-hidden !p-0'}>
      <div className="flex items-center justify-between gap-2 px-5 pt-5">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#581E4B]">
          <IconBrandFacebook size={18} aria-hidden /> NURA
        </span>
        {post.pinned && <span className={pill + ' gap-1'}><IconPin size={13} aria-hidden /> Fijada</span>}
      </div>
      {post.created_time && <time dateTime={post.created_time} className="mt-1 block px-5 text-xs text-[#766C72]">
        {new Date(post.created_time).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
      </time>}
      {post.full_picture ? (
        <img src={post.full_picture} alt="Imagen de la publicación de NURA en Facebook" loading="lazy" referrerPolicy="no-referrer"
          className="mt-4 aspect-[4/3] w-full bg-[#F5F1F5] object-cover" />
      ) : (
        <div aria-hidden="true" className="mt-4 grid aspect-[4/3] place-items-center bg-[#F3EEF6] text-[#AD98BF]">
          <IconBrandFacebook size={54} stroke={1} />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <p className="whitespace-pre-line break-words text-sm leading-6 text-[#40373C]">{post.message || 'Nueva publicación de NURA.'}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
          {post.permalink_url && <a href={post.permalink_url} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#581E4B] underline">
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
  const [posts, setPosts] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [pins, setPins] = useState([])
  const [pinsError, setPinsError] = useState('')
  const [saving, setSaving] = useState('')
  const [notice, setNotice] = useState('')
  const sentinel = useRef(null)
  const generation = useRef(0)
  const busy = useRef(false)
  const writing = useRef(false)
  const scrolled = useRef(false)

  useEffect(() => {
    const current = ++generation.current
    let active = true
    setLoading(true)
    setError('')
    setMoreError('')
    setLoadingMore(false)
    setCursor(null)
    busy.current = false
    scrolled.current = false
    listFacebookPosts(token)
      .then(data => { if (active) { setPosts(data.posts); setCursor(data.next_cursor) } })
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

  const loadMore = useCallback(async (manual = false) => {
    if (!cursor || loading || busy.current || (moreError && !manual)) return
    const current = generation.current
    busy.current = true
    setLoadingMore(true)
    setMoreError('')
    try {
      const data = await listFacebookPosts(token, cursor)
      if (generation.current !== current) return
      setPosts(previous => {
        const ids = new Set(previous.map(post => post.id))
        return [...previous, ...data.posts.filter(post => !ids.has(post.id))]
      })
      setCursor(data.next_cursor === cursor ? null : data.next_cursor)
    } catch (failure) {
      if (generation.current === current) setMoreError(failure.message)
    } finally {
      if (generation.current === current) { busy.current = false; setLoadingMore(false) }
    }
  }, [cursor, loading, moreError, token])

  useEffect(() => {
    const node = sentinel.current
    if (!node || !cursor || loading) return
    const onScroll = () => {
      scrolled.current = true
      if (node.getBoundingClientRect().top < window.innerHeight + 120) loadMore()
    }
    const observer = new IntersectionObserver(entries => {
      if (scrolled.current && entries.some(entry => entry.isIntersecting)) loadMore()
    }, { rootMargin: '120px' })
    observer.observe(node)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { observer.disconnect(); window.removeEventListener('scroll', onScroll) }
  }, [cursor, loading, loadMore])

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
    <section aria-labelledby="facebook-feed-title" className="space-y-6">
      <header className={banner + ' !p-4 sm:!p-8'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={eyebrow + ' hidden sm:block'}>Conoce nuestro trabajo</p>
          <span className={pill}><IconBrandFacebook size={15} aria-hidden /> Página pública</span>
        </div>
        <h2 id="facebook-feed-title" className="mt-2 font-serif text-[22px] leading-tight font-semibold text-[#581E4B] sm:mt-3 sm:text-3xl">Publicaciones de Facebook</h2>
        <p className="mt-2 max-w-2xl text-[13px] leading-5 text-[#6F636B] sm:mt-3 sm:text-sm sm:leading-6"><span className="sm:hidden">Novedades de NURA. Las publicaciones fijadas aparecen primero.</span><span className="hidden sm:inline">Novedades, ideas y actividades de NURA. Las publicaciones fijadas aparecen primero; sigue bajando para descubrir más.</span></p>
        <p className="mt-2 hidden max-w-2xl text-xs leading-5 text-[#766C72] sm:block">Solo lectura. No compartimos tu Foro ni datos de NURA con Facebook. Las imágenes se cargan desde los servidores de Meta.</p>
        <details className="mt-2 text-xs leading-5 text-[#766C72] sm:hidden">
          <summary className="cursor-pointer py-1 font-medium">Sobre la privacidad</summary>
          <p className="mt-1">Solo lectura. No compartimos tu Foro ni datos de NURA con Facebook. Las imágenes se cargan desde los servidores de Meta.</p>
        </details>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#766C72]">{canManage ? 'Selecciona hasta tres publicaciones para destacar.' : 'Un espacio para conocer y compartir.'}</p>
        <button type="button" className={ghost} disabled={loading || Boolean(saving)} onClick={() => setAttempt(value => value + 1)}>
          <IconRefresh size={16} aria-hidden /> Actualizar publicaciones
        </button>
      </div>
      {canManage && <aside className={card} aria-label="Administrar publicaciones fijadas">
        <h3 className="font-semibold text-[#581E4B]">Publicaciones fijadas · {pins.length}/3</h3>
        <p className="mt-2 text-xs leading-5 text-[#766C72]">La selección se guarda para todas las personas. Puedes desfijar por identificador aunque Facebook no esté disponible.</p>
        {pins.length > 0 && <ul className="mt-3 flex flex-wrap gap-3">{pins.map(pin => (
          <li key={pin.post_id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl bg-[#F5F0F5] px-3 py-2">
            <span className="break-all text-xs text-[#581E4B]">{pin.posicion}. {pin.post_id}</span>
            <button type="button" className="min-h-10 text-xs font-semibold text-[#581E4B] underline" disabled={Boolean(saving)}
              aria-label={'Quitar fijada ' + pin.post_id} onClick={() => changePin(pin.post_id, false)}>Desfijar</button>
          </li>
        ))}</ul>}
        {pinsError && <p role="alert" className="mt-3 text-sm text-[#A02C41]">{pinsError}</p>}
        {notice && <p role="status" className="mt-3 text-sm text-[#3E623A]">{notice}</p>}
      </aside>}
      {loading && <p role="status" className={card}>Cargando publicaciones de Facebook…</p>}
      {!loading && error && <div className={card}>
        <p role="alert" className="text-sm text-[#A02C41]">{error}</p>
        <button type="button" className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Reintentar</button>
      </div>}
      {!loading && !error && <>
        {posts.length === 0 ? <p role="status" className={card}>No hay publicaciones de Facebook disponibles.</p> : (
          <div className="grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-3" aria-label="Publicaciones de NURA">
            {posts.map(post => <PostCard key={post.id} post={post} canManage={canManage} saving={saving}
              full={pins.length >= 3} onPin={changePin} />)}
          </div>
        )}
        {cursor && <div ref={sentinel} className="flex flex-col items-center gap-3 py-6">
          {moreError && <p role="alert" className="text-sm text-[#A02C41]">{moreError}</p>}
          {loadingMore && <p role="status" className="text-sm text-[#766C72]">Cargando más publicaciones…</p>}
          <button type="button" className={ghost} disabled={loadingMore} onClick={() => loadMore(true)}>
            {moreError ? 'Reintentar cargar más' : 'Ver más publicaciones'}
          </button>
        </div>}
        {posts.length > 0 && !cursor && <p className="py-3 text-center text-xs text-[#766C72]">Estás al día con las publicaciones disponibles.</p>}
      </>}
    </section>
  )
}
