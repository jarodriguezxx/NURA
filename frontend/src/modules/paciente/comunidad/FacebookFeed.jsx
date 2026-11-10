import { useEffect, useState } from 'react'
import { listFacebookPosts } from '../../../services/comunidad.js'
import { card, eyebrow, ghost } from '../../../components/ui.js'

export default function FacebookFeed({ token }) {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listFacebookPosts(token)
      .then(data => { if (active) setPosts(data) })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, attempt])

  return (
    <section aria-labelledby="facebook-feed-title" aria-busy={loading} className="space-y-5">
      <div>
        <p className={eyebrow}>Página de NURA · Solo lectura</p>
        <h2 id="facebook-feed-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">Publicaciones de Facebook</h2>
        <p className="mt-2 text-sm text-[#766C72]">Lo último que compartimos en nuestra página pública. Este contenido es independiente del muro privado; no se envían tus publicaciones ni datos de NURA a Facebook.</p>
      </div>
      {loading && <p role="status" className={card}>Cargando publicaciones de Facebook…</p>}
      {!loading && error && (
        <div className={card}>
          <p role="alert" className="text-sm text-[#A02C41]">{error}</p>
          <button type="button" className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Reintentar</button>
        </div>
      )}
      {!loading && !error && (posts.length === 0 ? (
        <p role="status" className={card}>No hay publicaciones de Facebook disponibles.</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {posts.map(post => (
            <article key={post.id} className={card + ' min-w-0'}>
              <strong className="text-sm text-[#40373C]">NURA · Facebook</strong>
              {post.created_time && <time dateTime={post.created_time} className="mt-1 block text-xs text-[#766C72]">
                {new Date(post.created_time).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
              </time>}
              {post.full_picture && <img src={post.full_picture} alt="Imagen de la publicación de NURA en Facebook" loading="lazy" referrerPolicy="no-referrer" className="mt-4 aspect-video w-full rounded-xl object-cover" />}
              <p className="mt-4 whitespace-pre-line break-words text-sm leading-relaxed text-[#40373C]">{post.message || 'Nueva publicación de NURA.'}</p>
              {post.permalink_url && <a href={post.permalink_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-[#581E4B] underline">
                Ver en Facebook <span className="sr-only">(abre en otra pestaña)</span>
              </a>}
            </article>
          ))}
        </div>
      ))}
    </section>
  )
}
