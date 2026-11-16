import { useCallback, useEffect, useState } from 'react'
import { IconEdit, IconMessageCircle, IconSend, IconTrash } from '@tabler/icons-react'
import { createComment, deleteComment, fetchComments, updateComment } from '../services/talleres.js'

const primaryChico = 'inline-flex items-center gap-1.5 rounded-[10px] bg-[#581E4B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#71305F] disabled:opacity-60'
const ghostChico = 'inline-flex items-center gap-1.5 rounded-[10px] border border-[#D6CDD3] px-3 py-1.5 text-[12px] font-semibold text-[#581E4B] hover:bg-[#FCFAF2] disabled:opacity-60'
const editarLink = 'inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#581E4B] hover:underline disabled:opacity-60'
const quitarLink = 'inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8B2C41] hover:underline disabled:opacity-60'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'

function Cuándo(valor) {
  if (!valor) return ''
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return ''
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(fecha)
}

// The conversation of one Chat ficha: a flat, chronological list (no reply threads).
// Only accepted participants write; everyone edits their own message, and `moderar`
// (the specialist's view) reads everything and may delete any message.
export default function ChatFicha({ token, idActividad, moderar = false, cerrado = false }) {
  const [comentarios, setComentarios] = useState(null)
  const [error, setError] = useState('')
  const [texto, setTexto] = useState('')
  const [editando, setEditando] = useState(null) // id_comentario en edición
  const [borrador, setBorrador] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setComentarios(await fetchComments(token, idActividad))
      setError('')
    } catch (failure) {
      setError(failure.message)
    }
  }, [token, idActividad])

  useEffect(() => { cargar() }, [cargar])

  async function enviar(event) {
    event.preventDefault()
    const limpio = texto.trim()
    if (!limpio) return
    setOcupado(true)
    setError('')
    try {
      await createComment(token, idActividad, limpio)
      setTexto('')
      await cargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setOcupado(false)
    }
  }

  async function guardar(event, idComentario) {
    event.preventDefault()
    const limpio = borrador.trim()
    if (!limpio) return
    setOcupado(true)
    setError('')
    try {
      await updateComment(token, idActividad, idComentario, limpio)
      setEditando(null)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setOcupado(false)
    }
  }

  async function quitar(idComentario) {
    const seguro = window.confirm('¿Borrar este mensaje de la conversación?')
    if (!seguro) return
    setOcupado(true)
    setError('')
    try {
      await deleteComment(token, idActividad, idComentario)
      await cargar()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="mt-4">
      {!moderar && !cerrado && (
        <form onSubmit={enviar} className="grid gap-2 rounded-[14px] bg-[#FCFAF2] p-3">
          <label className="text-[12px] font-semibold text-[#40373C]" htmlFor={`chat-${idActividad}`}>
            Escribe un mensaje
          </label>
          <textarea id={`chat-${idActividad}`} rows={2} maxLength={2000} value={texto}
            onChange={event => setTexto(event.target.value)} className={input}
            placeholder="Pregunta, comparte tu avance o saluda al grupo" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] leading-relaxed text-[#766C72]">
              Tu mensaje queda en el chat del curso y podrás editarlo o borrarlo después.
            </p>
            <button type="submit" className={primaryChico} disabled={ocupado || !texto.trim()}>
              <IconSend size={14} aria-hidden /> {ocupado ? 'Enviando…' : 'Enviar'}
            </button>
          </div>
        </form>
      )}

      {moderar && (
        <p className="text-[12px] leading-relaxed text-[#766C72]">
          Solo las participantes aceptadas escriben aquí: tú puedes leer la conversación y borrar cualquier mensaje.
        </p>
      )}
      {cerrado && !moderar && (
        <p className="text-[12px] leading-relaxed text-[#766C72]">
          Este curso terminó: la conversación queda como referencia, solo lectura.
        </p>
      )}

      {error && <p role="alert" className={errorClass + ' mt-3'}>{error}</p>}

      <ul className="mt-3 space-y-2">
        {comentarios === null && <li className="text-[13px] text-[#766C72]">Cargando la conversación…</li>}
        {comentarios && comentarios.length === 0 && (
          <li className="flex items-center gap-2 rounded-[14px] border border-dashed border-[#D6CDD3] px-3 py-3 text-[13px] text-[#766C72]">
            <IconMessageCircle size={16} aria-hidden />
            Todavía no hay mensajes en este chat.
          </li>
        )}
        {comentarios && comentarios.map(comentario => (
          <li key={comentario.id_comentario} className="rounded-[14px] border border-[#ECE4E7] bg-white px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#40373C]">
                {comentario.autor}
                {comentario.propio && <span className="ml-1.5 font-normal text-[#766C72]">(tú)</span>}
                <span className="ml-2 text-[11px] font-normal text-[#766C72]">{Cuándo(comentario.creada_en)}</span>
                {comentario.actualizada_en && (
                  <span className="ml-1.5 text-[11px] font-normal text-[#766C72]">· editado</span>
                )}
              </p>
              {(comentario.propio || moderar) && !cerrado && (
                <span className="flex flex-wrap gap-3">
                  {comentario.propio && (
                    <button type="button" className={editarLink} disabled={ocupado}
                      onClick={() => { setError(''); setEditando(comentario.id_comentario); setBorrador(comentario.texto) }}>
                      <IconEdit size={13} aria-hidden /> Editar
                    </button>
                  )}
                  <button type="button" className={quitarLink} disabled={ocupado}
                    onClick={() => quitar(comentario.id_comentario)}>
                    <IconTrash size={13} aria-hidden /> Borrar
                  </button>
                </span>
              )}
            </div>

            {editando === comentario.id_comentario ? (
              <form onSubmit={event => guardar(event, comentario.id_comentario)} className="mt-2 grid gap-2">
                <textarea rows={2} maxLength={2000} value={borrador}
                  onChange={event => setBorrador(event.target.value)} className={input}
                  aria-label="Editar mensaje" />
                <div className="flex gap-2">
                  <button type="submit" className={primaryChico} disabled={ocupado}>
                    {ocupado ? 'Guardando…' : 'Guardar'}
                  </button>
                  <button type="button" className={ghostChico} disabled={ocupado}
                    onClick={() => { setEditando(null); setError('') }}>
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-[#40373C]">
                {comentario.texto}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
