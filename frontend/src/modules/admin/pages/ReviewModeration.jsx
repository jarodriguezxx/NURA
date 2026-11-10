import { useEffect, useState } from 'react'
import ReviewStars from '../../../components/ReviewStars.jsx'
import { listPendingReviews, moderateReview } from '../../../services/resenas.js'

export default function ReviewModeration({ token }) {
  const [reviews, setReviews] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    listPendingReviews(token)
      .then((items) => { if (active) setReviews(items) })
      .catch((failure) => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [token])

  async function decide(id, estado) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await moderateReview(token, id, estado)
      setReviews(await listPendingReviews(token))
      setNotice(estado === 'aprobada' ? 'Reseña aprobada y publicada en Inicio.' : 'Reseña rechazada.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-[26px] border border-[#ECE4E7] bg-white p-6">
      <h2 className="font-serif text-xl font-bold text-[#581E4B]">Reseñas pendientes</h2>
      <p className="mt-2 text-sm">Revisa los comentarios antes de publicarlos en la portada.</p>
      {error && <p role="alert" className="account-error">{error}</p>}
      {notice && <p role="status" className="account-status">{notice}</p>}
      {!reviews && !error && <p role="status">Cargando reseñas…</p>}
      {reviews?.length === 0 && <p className="mt-4">No hay reseñas pendientes.</p>}
      {reviews?.length > 0 && (
        <ul className="mt-5 grid gap-4">
          {reviews.map(({ id, tema, estrellas, comentario }) => (
            <li key={id} className="grid gap-2 rounded-xl border border-[#ECE4E7] p-4">
              <h3 className="font-semibold">{tema}</h3>
              <ReviewStars value={estrellas} />
              <p className="break-words whitespace-pre-wrap">{comentario}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={`Revisión de la reseña ${id}`}>
                <button type="button" className="account-secondary" disabled={busy} onClick={() => decide(id, 'aprobada')}>Aprobar y publicar</button>
                <button type="button" className="account-secondary" disabled={busy} onClick={() => decide(id, 'rechazada')}>Rechazar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
