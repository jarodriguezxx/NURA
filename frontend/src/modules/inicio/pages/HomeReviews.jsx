import { useEffect, useState } from 'react'
import ReviewStars from '../../../components/ReviewStars.jsx'
import { listPublicReviews, submitReview } from '../../../services/resenas.js'

const topics = ['Experiencia general', 'Consulta nutricional', 'Cursos y talleres', 'Mi diario']
const ratings = [1, 2, 3, 4, 5]

export default function HomeReviews() {
  const [reviews, setReviews] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [rating, setRating] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    listPublicReviews()
      .then((items) => { if (active) setReviews(items) })
      .catch(() => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [])

  async function send(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setStatus('')
    setError('')
    setBusy(true)
    try {
      await submitReview({
        tema: data.get('tema'),
        estrellas: rating,
        comentario: data.get('comentario').trim(),
      })
      form.reset()
      setRating(0)
      setStatus('Gracias. Tu reseña se envió para revisión.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="resenas" className="home-section home-reviews" aria-labelledby="home-reviews-title">
      <p className="home-kicker">Experiencias de la comunidad</p>
      <h2 id="home-reviews-title">Reseñas</h2>
      <p className="home-section-copy">Conoce lo que otras personas comparten sobre su experiencia en Flor de higo.</p>
      {loadError && <p role="status">Las reseñas no están disponibles en este momento.</p>}
      {!reviews && !loadError && <p role="status">Cargando reseñas…</p>}
      {reviews?.length === 0 && <p>Aún no hay reseñas publicadas.</p>}
      {reviews?.length > 0 && (
        <div className="home-review-grid">
          {reviews.map(({ id, tema, estrellas, comentario }) => (
            <figure key={id} className="home-review-card">
              <ReviewStars value={estrellas} />
              <blockquote><p>«{comentario}»</p></blockquote>
              <figcaption>{tema}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <details className="home-review-write">
        <summary className="home-button">Escribir una reseña</summary>
        <form className="home-review-form" onSubmit={send}>
          <p id="home-review-help">Tu comentario podrá publicarse después de la revisión. Evita incluir nombres o datos personales.</p>
          <fieldset className="home-review-rating">
            <legend>Calificación</legend>
            <div>
              {ratings.map((value) => (
                <label key={value}>
                  <input type="radio" name="estrellas" value={value} required checked={rating === value} onChange={() => setRating(value)}
                    aria-label={value === 1 ? '1 estrella' : `${value} estrellas`} />
                  <span aria-hidden="true">{value <= rating ? '★' : '☆'}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="home-review-topic">¿Sobre qué quieres opinar?</label>
          <select id="home-review-topic" name="tema">{topics.map((topic) => <option key={topic}>{topic}</option>)}</select>
          <label htmlFor="home-review-comment">Tu comentario</label>
          <textarea id="home-review-comment" name="comentario" rows={4} minLength={10} maxLength={500}
            aria-describedby="home-review-help" required placeholder="Cuéntanos cómo fue tu experiencia." />
          <button className="home-button" type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar reseña'}</button>
          {status && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
        </form>
      </details>
    </section>
  )
}
