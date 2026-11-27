import { useEffect, useState } from 'react'
import {
  IconArrowLeft,
  IconCalendarEvent,
  IconChevronRight,
  IconClock,
  IconMapPin,
  IconPencil,
  IconTrash,
} from '@tabler/icons-react'
import { formatoDia, formatoHora, ordenarEntradas } from './diarioModel.js'
import './diary.css'

const labelHeading = 'diary-heading text-xs font-semibold uppercase tracking-[0.12em]'

function EscalaLeida({ title, value, max, low, high }) {
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="diary-label text-sm font-semibold">{title}</p>
        <span className="diary-badge rounded-full px-3 py-1 text-xs font-bold">{value} / {max}</span>
      </div>
      <div className="diary-track mt-2 h-2 w-full overflow-hidden rounded-full">
        <div className="diary-track-fill h-full rounded-full" style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <div className="diary-muted mt-1 flex justify-between text-xs">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

export default function DiaryHistory({ entries, onBack, onEdit, onDelete, busy, filtered = false, controls, loading = false, readOnly = false, initialSelectedId = null, embedded = false, onOpen }) {
  const [selectedId, setSelectedId] = useState(initialSelectedId)
  const [confirming, setConfirming] = useState(false)
  const ordenadas = ordenarEntradas(entries)
  const seleccionada = entries.find(entrada => entrada.id === selectedId)
  const hasSelection = Boolean(seleccionada)
  useEffect(() => {
    document.getElementById(hasSelection ? 'diary-detail-title' : 'diary-history-title')?.focus()
  }, [selectedId, hasSelection])
  useEffect(() => {
    if (confirming) document.getElementById('diary-delete-cancel')?.focus()
  }, [confirming])

  if (seleccionada) {
    return (
      <div className="diary mx-auto max-w-4xl space-y-6 pb-8">
        <button type="button" onClick={() => { setConfirming(false); if (readOnly) onBack(); else setSelectedId(null) }}
          className="diary-link inline-flex items-center gap-2 text-sm font-semibold hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver al historial
        </button>
        <section className="diary-card rounded-[28px] p-6 shadow-sm sm:p-8">
          <div className="diary-border flex flex-wrap items-start justify-between gap-4 border-b pb-5">
            <div>
              <p className={labelHeading}>REGISTRO DE MI DIARIO</p>
              <h3 id="diary-detail-title" tabIndex={-1} className="diary-heading mt-2 text-2xl font-semibold">{seleccionada.pacienteNombre && `${seleccionada.pacienteNombre} · `}{seleccionada.momento}</h3>
              <p className="diary-muted mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5"><IconCalendarEvent size={16} aria-hidden /> {formatoDia(seleccionada.fecha)}</span>
                <span className="inline-flex items-center gap-1.5"><IconClock size={16} aria-hidden /> {formatoHora(seleccionada.fecha)}</span>
                {seleccionada.lugar && <span className="inline-flex items-center gap-1.5"><IconMapPin size={16} aria-hidden /> {seleccionada.lugar}</span>}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-8 md:grid-cols-2">
            <div>
              <p className={labelHeading}>ANTES Y DURANTE</p>
              <EscalaLeida title="Hambre al empezar" value={seleccionada.hambre} max={10} low="Nada de hambre" high="Hambre extrema" />
              <p className="mt-4 text-sm">Tipo de hambre: <strong className="font-semibold">{seleccionada.tipoHambre}</strong></p>
              <div className="mt-4 flex flex-wrap gap-2">
                {seleccionada.emociones.length
                  ? seleccionada.emociones.map(emocion => (
                    <span key={emocion} className="diary-badge rounded-full px-3 py-1.5 text-xs font-medium">{emocion}</span>
                  ))
                  : <small className="diary-muted text-xs">No registraste emociones ese día.</small>}
              </div>
              {seleccionada.otraEmocion && <p className="mt-3 text-sm">Otra emoción: {seleccionada.otraEmocion}</p>}
              <EscalaLeida title="Atención al comer" value={seleccionada.atencion} max={5} low="Con distracciones" high="Plenamente presente" />
            </div>
            <div>
              <p className={labelHeading}>EL ALIMENTO</p>
              <p className="mt-3 text-sm leading-relaxed">{seleccionada.comida}</p>
              <p className={labelHeading + ' mt-6'}>DESPUÉS DE COMER</p>
              <EscalaLeida title="Satisfacción" value={seleccionada.satisfaccion} max={10} low="Sigo con hambre" high="Malestar físico" />
              <EscalaLeida title="Culpa percibida" value={seleccionada.culpa} max={5} low="Sin culpa" high="Culpa intensa" />
              <p className={labelHeading + ' mt-6'}>MIS PENSAMIENTOS</p>
              <p className="mt-3 text-sm leading-relaxed">
                {seleccionada.pensamientos || 'Ese día no escribiste reflexiones; también está bien.'}
              </p>
            </div>
          </div>

          {!readOnly && confirming && <div role="alert" className="diary-delete-confirm mt-6 rounded-2xl border p-5">
            <p className="diary-heading font-semibold">¿Eliminar este registro?</p>
            <p className="mt-2 text-sm">Esta acción no se puede deshacer.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button id="diary-delete-cancel" disabled={busy} className="diary-secondary" onClick={() => { setConfirming(false); requestAnimationFrame(() => document.getElementById('diary-delete-trigger')?.focus()) }}>Conservar registro</button>
              <button disabled={busy} className="diary-primary" onClick={() => onDelete(seleccionada.id)}>{busy ? 'Eliminando…' : 'Sí, eliminar registro'}</button>
            </div>
          </div>}
          {!readOnly && <div className="diary-border mt-8 flex flex-wrap items-center gap-3 border-t pt-5">
            <button type="button" disabled={busy} onClick={() => onEdit(seleccionada)}
              className="diary-primary disabled:opacity-60">
              <IconPencil size={18} aria-hidden /> Editar registro
            </button>
            <button type="button" id="diary-delete-trigger" disabled={busy} onClick={() => setConfirming(true)}
              className="diary-secondary diary-danger disabled:opacity-60">
              <IconTrash size={18} aria-hidden /> {busy ? 'Procesando…' : 'Eliminar registro'}
            </button>
          </div>}

        </section>
      </div>
    )
  }

  return (
    <div className="diary mx-auto max-w-4xl space-y-6 pb-8">
      {!embedded && <button type="button" onClick={onBack} className="diary-link inline-flex items-center gap-2 text-sm font-semibold hover:underline">
        <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
      </button>}
      {!embedded && <h2 id="diary-history-title" tabIndex={-1} className="diary-heading text-3xl font-semibold">Historial</h2>}
      {controls}
      {loading ? <p role="status" className="diary-muted py-8 text-sm">Cargando tu historial…</p>
        : !ordenadas.length ? <section className="diary-card rounded-2xl p-8 text-center">
          <h3 className="diary-heading text-xl">{filtered ? 'No hay registros para estos filtros' : readOnly ? 'Esta paciente aún no tiene registros' : 'Tu historial está vacío por ahora'}</h3>
          <p className="diary-muted mt-2 text-sm">{filtered ? 'Prueba con otras fechas o selecciona todos los momentos.' : readOnly ? 'Los registros de esta paciente se mostrarán aquí automáticamente.' : 'Puedes comenzar un registro desde el inicio de Mi diario.'}</p>
        </section> : <div className="space-y-4">
          {ordenadas.map((entrada, index) => {
            const nuevaEtiqueta = index === 0 || formatoDia(entrada.fecha) !== formatoDia(ordenadas[index - 1].fecha)
            return (
              <div key={entrada.id} className="space-y-2">
                {nuevaEtiqueta && <p className="diary-muted px-1 text-xs font-semibold uppercase tracking-[0.11em]">{formatoDia(entrada.fecha)}</p>}
                <button type="button" onClick={() => { if (onOpen) onOpen(entrada); else { setConfirming(false); setSelectedId(entrada.id) } }}
                  className="diary-history-item flex w-full items-center gap-4 rounded-2xl border p-5 text-left transition">
                  <div className="min-w-0 flex-1">
                    <h3 className="diary-heading text-lg font-bold">{entrada.momento}</h3>
                    <p className="diary-muted mt-1 truncate text-sm">{formatoHora(entrada.fecha)} · {entrada.comida}</p>
                  </div>
                  <IconChevronRight size={18} className="diary-link shrink-0" aria-hidden />
                  <span className="sr-only">Ver detalle</span>
                </button>
              </div>
            )
          })}
        </div>}
    </div>
  )
}
