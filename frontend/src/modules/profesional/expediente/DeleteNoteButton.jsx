import { useEffect, useRef, useState } from 'react'
import { IconTrash } from '@tabler/icons-react'
import { deletePatientNote } from '../../../services/pacientes.js'

export default function DeleteNoteButton({ token, userId, note, fecha, onDeleted }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef(null)
  useEffect(() => {
    if (!open) return
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [open])
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await deletePatientNote(token, userId, note.id_nota)
      onDeleted(note.id_nota)
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }
  return <>
    <button type="button" onClick={() => { setError(''); setOpen(true) }}
      className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#8B2C41]">
      <IconTrash size={16} aria-hidden /> Borrar nota
    </button>
    {open && <dialog ref={dialog} aria-labelledby={'delete-note-'+note.id_nota}
      onCancel={event => { event.preventDefault(); if (!busy) setOpen(false) }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[#ECE4E7] bg-white p-6 text-[#40373C] shadow-xl backdrop:bg-black/40">
      <h2 id={'delete-note-'+note.id_nota} className="font-serif text-2xl font-semibold text-[#581E4B]">Borrar nota</h2>
      <p className="mt-3 text-sm">La nota se quitará del expediente y no se incluirá en nuevos resúmenes con IA.</p>
      <p className="mt-3 text-xs text-[#766C72]">{note.autor_nombre} · {fecha}</p>
      <p className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#F5EDF3] p-3 text-sm">{note.texto}</p>
      {error && <p role="alert" className="mt-4 text-sm text-[#A02C41]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" autoFocus disabled={busy} onClick={() => setOpen(false)}
          className="min-h-11 rounded-xl border border-[#D6CDD3] px-4 text-sm disabled:opacity-60">Cancelar</button>
        <button type="button" disabled={busy} onClick={remove}
          className="min-h-11 rounded-xl bg-[#8B2C41] px-4 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Borrando…' : 'Confirmar borrado'}
        </button>
      </div>
    </dialog>}
  </>
}
