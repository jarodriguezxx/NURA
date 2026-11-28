import { useEffect, useRef, useState } from 'react'
import { deleteWorkshop } from '../../../services/talleres.js'

export default function EliminarCursoDialog({ token, taller, onCancel, onDeleted }) {
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await deleteWorkshop(token, taller.id)
      onDeleted(taller.id)
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }
  return (
    <dialog ref={dialog} aria-labelledby="eliminar-curso-title" aria-describedby="eliminar-curso-description"
      onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[#ECE4E7] bg-white p-6 text-[#40373C] shadow-xl backdrop:bg-black/40">
      <h2 id="eliminar-curso-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Eliminar {taller.tipo_programa?.toLowerCase() || 'curso'}</h2>
      <div id="eliminar-curso-description" className="mt-4 space-y-3 text-sm leading-relaxed">
        <p>Vas a eliminar <strong className="break-words">{taller.nombre}</strong> y sus fichas de Flor de higo. Esta acción no se puede deshacer.</p>
        <p>Solo se borran cursos sin inscripciones, pagos, evidencias ni comentarios. Las solicitudes rechazadas sin pagos y los recordatorios de sesiones pasadas no lo impiden. Los archivos de Drive se conservarán.</p>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#FCF1F3] p-3 text-sm text-[#8B2C41]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" autoFocus disabled={busy} onClick={onCancel}
          className="min-h-11 rounded-xl border border-[#D6CDD3] px-4 text-sm disabled:opacity-60">Cancelar</button>
        <button type="button" disabled={busy} onClick={remove}
          className="min-h-11 rounded-xl bg-[#8B2C41] px-4 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Eliminando…' : 'Confirmar eliminación'}
        </button>
      </div>
    </dialog>
  )
}
