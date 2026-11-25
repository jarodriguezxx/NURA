import { useEffect, useId, useRef, useState } from 'react'
import { deleteForumTag, listManagedTags, saveForumTag } from '../../services/moderacion.js'
import { card, ghost, input, label, primary } from '../ui.js'

export default function ForumTagsManager({ token, onChanged }) {
  const nameId = useId()
  const [tags, setTags] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const writing = useRef(false)
  const field = useRef(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listManagedTags(token).then(data => { if (active) setTags(data) })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, attempt])

  async function change(work, message) {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const saved = await work()
      setTags(previous => [...previous.filter(tag => tag.id !== saved.id), saved])
      setName('')
      setEditing(null)
      setDeleting(null)
      setNotice(message)
      onChanged?.()
    } catch (failure) { setError(failure.message) }
    finally { writing.current = false; setBusy(false) }
  }

  return <details className={card} aria-label="Administrar etiquetas del Foro">
    <summary className="cursor-pointer font-semibold text-[#581E4B]">Etiquetas del Foro</summary>
    <p className="mt-3 text-sm text-[#766C72]">Agrega o renombra las etiquetas disponibles. Eliminar una impide elegirla en publicaciones nuevas; las que ya la tienen se conservan y siguen pudiéndose buscar.</p>
    {loading && <p role="status" className="mt-3 text-sm">Cargando etiquetas…</p>}
    {error && <div className="mt-3"><p role="alert" className="text-sm text-[#A02C41]">{error}</p>
      <button type="button" className={ghost + ' mt-2'} disabled={busy || loading} onClick={() => setAttempt(value => value + 1)}>Actualizar etiquetas</button></div>}
    {notice && <p role="status" className="mt-3 text-sm text-[#3E623A]">{notice}</p>}
    <form aria-label="Guardar etiqueta" className="mt-4 space-y-3" onSubmit={event => {
      event.preventDefault()
      change(() => saveForumTag(token, name, editing), editing ? 'Etiqueta actualizada.' : 'Etiqueta agregada.')
    }}>
      <label className={label} htmlFor={nameId}>{editing ? 'Nuevo nombre de la etiqueta' : 'Nueva etiqueta'}</label>
      <input ref={field} id={nameId} className={input} value={name} required minLength={2} maxLength={32} disabled={busy || loading}
        onChange={event => setName(event.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary} disabled={busy || loading || name.trim().length < 2}>{busy ? 'Guardando…' : editing ? 'Guardar etiqueta' : 'Agregar etiqueta'}</button>
        {editing && <button type="button" className={ghost} disabled={busy} onClick={() => { setEditing(null); setName('') }}>Cancelar edición</button>}
      </div>
    </form>
    {!loading && <ul className="mt-4 space-y-3">{tags.filter(tag => tag.activa).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(tag =>
      <li key={tag.id} className="rounded-xl border border-[#ECE4E7] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="break-words text-sm text-[#40373C]">{tag.nombre}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={ghost} disabled={busy} aria-label={`Renombrar etiqueta ${tag.nombre}`} onClick={() => {
              setEditing(tag.id); setName(tag.nombre); setDeleting(null); field.current?.focus()
            }}>Renombrar</button>
            <button type="button" className={ghost} disabled={busy} aria-label={`Eliminar etiqueta ${tag.nombre}`} onClick={() => setDeleting(tag.id)}>Eliminar</button>
          </div>
        </div>
        {deleting === tag.id && <div className="mt-3 space-y-2">
          <p className="text-sm text-[#766C72]">¿Eliminar «{tag.nombre}» del selector de nuevas publicaciones? No se borrará ninguna publicación.</p>
          <button type="button" className={ghost} disabled={busy} onClick={() => change(() => deleteForumTag(token, tag.id), 'Etiqueta eliminada del selector de nuevas publicaciones.')}>Confirmar eliminación</button>
          <button type="button" className={ghost} disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
        </div>}
      </li>)}</ul>}
  </details>
}
