import { useEffect, useRef, useState } from 'react'
import { IconCalendarEvent, IconChevronDown } from '@tabler/icons-react'
import { MOMENTOS } from './diarioModel.js'

export default function DiaryFilters({
  filters,
  onChange,
  loading,
  busy = false,
  total = 0,
  authorized = false
}) {
  const [draft, setDraft] = useState({ ...filters })
  const [filterError, setFilterError] = useState('')
  const dateFilter = useRef(null)
  useEffect(() => {
    function closeOutside(event) {
      if (!dateFilter.current?.contains(event.target)) dateFilter.current?.removeAttribute('open')
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  function closeDateFilter() {
    dateFilter.current?.removeAttribute('open')
    dateFilter.current?.querySelector('summary')?.focus()
  }
  function applyFilters(event) {
    event.preventDefault()
    if (draft.desde && draft.hasta && draft.desde > draft.hasta) {
      setFilterError('La fecha inicial debe ser anterior o igual a la fecha final.')
      return
    }
    setFilterError('')
    onChange({ ...filters, desde: draft.desde, hasta: draft.hasta })
    closeDateFilter()
  }
  const dateLabel =
    filters.desde || filters.hasta
      ? `${filters.desde ? filters.desde.split('-').reverse().join('/') : 'Inicio'} – ${filters.hasta ? filters.hasta.split('-').reverse().join('/') : 'Hoy'}`
      : 'Todas las fechas'
  return (
    <div className="flex flex-wrap items-center gap-3" aria-label="Filtros del historial">
      <details
        ref={dateFilter}
        className="relative w-full sm:w-auto"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            closeDateFilter()
          }
        }}
      >
        <summary
          onClick={() => {
            if (!dateFilter.current.open) {
              setDraft({ ...filters })
              setFilterError('')
            }
          }}
          className="diary-input flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-2.5 text-sm [&::-webkit-details-marker]:hidden"
        >
          <IconCalendarEvent size={18} aria-hidden /> {dateLabel}
          <IconChevronDown size={16} className="ml-auto" aria-hidden />
        </summary>
        <form
          onSubmit={applyFilters}
          aria-label="Filtrar por fechas"
          className="diary-popover absolute left-0 top-full z-20 mt-2 w-[min(26rem,calc(100vw-4rem))] rounded-2xl border p-5 shadow-lg"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="diary-filter-desde" className="diary-muted text-sm">
                Desde
              </label>
              <input
                id="diary-filter-desde"
                type="date"
                value={draft.desde}
                aria-invalid={Boolean(filterError)}
                aria-describedby={filterError ? 'diary-filter-error' : undefined}
                onChange={(event) => setDraft({ ...draft, desde: event.target.value })}
                className="diary-input mt-2 block w-full rounded-xl p-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="diary-filter-hasta" className="diary-muted text-sm">
                Hasta
              </label>
              <input
                id="diary-filter-hasta"
                type="date"
                value={draft.hasta}
                onChange={(event) => setDraft({ ...draft, hasta: event.target.value })}
                className="diary-input mt-2 block w-full rounded-xl p-2.5 text-sm"
              />
            </div>
          </div>
          {filterError && (
            <p id="diary-filter-error" role="alert" className="diary-danger mt-3 text-sm">
              {filterError}
            </p>
          )}
          <div className="mt-4 flex items-center gap-5">
            <button
              disabled={busy || loading}
              className="diary-primary disabled:opacity-60"
            >
              Aplicar
            </button>
            <button
              type="button"
              disabled={busy || loading}
              onClick={() => {
                onChange({ ...filters, desde: '', hasta: '' })
                setDraft({ ...filters, desde: '', hasta: '' })
                setFilterError('')
                closeDateFilter()
              }}
              className="diary-link text-sm font-semibold disabled:opacity-60"
            >
              Limpiar
            </button>
          </div>
        </form>
      </details>
      <label htmlFor="diary-filter-momento" className="sr-only">
        Momento del día
      </label>
      <select
        id="diary-filter-momento"
        value={filters.momento}
        disabled={busy || loading}
        onChange={(event) => onChange({ ...filters, momento: event.target.value })}
        className="diary-input min-h-11 w-full rounded-xl px-4 py-2.5 text-sm sm:w-auto sm:max-w-xs"
      >
        <option value="">Todos los momentos</option>
        {MOMENTOS.map((momento) => (
          <option key={momento}>{momento}</option>
        ))}
      </select>
      <p role="status" className="diary-muted text-sm sm:ml-auto">
        {loading
          ? 'Cargando…'
          : `${total} ${total === 1 ? 'registro' : 'registros'}${authorized ? (total === 1 ? ' autorizado' : ' autorizados') : ''}`}
      </p>
    </div>
  )
}
