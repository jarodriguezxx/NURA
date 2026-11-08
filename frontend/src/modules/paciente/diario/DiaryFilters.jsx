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
          className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl border border-[#D6CDD3] bg-white px-4 py-2.5 text-sm text-[#40373C] [&::-webkit-details-marker]:hidden"
        >
          <IconCalendarEvent size={18} aria-hidden /> {dateLabel}
          <IconChevronDown size={16} className="ml-auto" aria-hidden />
        </summary>
        <form
          onSubmit={applyFilters}
          aria-label="Filtrar por fechas"
          className="absolute left-0 top-full z-20 mt-2 w-[min(26rem,calc(100vw-4rem))] rounded-2xl border border-[#ECE4E7] bg-white p-5 shadow-lg"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="diary-filter-desde" className="text-sm text-[#766C72]">
                Desde
              </label>
              <input
                id="diary-filter-desde"
                type="date"
                value={draft.desde}
                aria-invalid={Boolean(filterError)}
                aria-describedby={filterError ? 'diary-filter-error' : undefined}
                onChange={(event) => setDraft({ ...draft, desde: event.target.value })}
                className="mt-2 block min-w-0 w-full rounded-xl border border-[#D6CDD3] p-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="diary-filter-hasta" className="text-sm text-[#766C72]">
                Hasta
              </label>
              <input
                id="diary-filter-hasta"
                type="date"
                value={draft.hasta}
                onChange={(event) => setDraft({ ...draft, hasta: event.target.value })}
                className="mt-2 block min-w-0 w-full rounded-xl border border-[#D6CDD3] p-2.5 text-sm"
              />
            </div>
          </div>
          {filterError && (
            <p id="diary-filter-error" role="alert" className="mt-3 text-sm text-[#A02C41]">
              {filterError}
            </p>
          )}
          <div className="mt-4 flex items-center gap-5">
            <button
              disabled={busy || loading}
              className="rounded-xl bg-[#581E4B] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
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
              className="text-sm font-semibold text-[#581E4B] disabled:opacity-60"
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
        className="min-h-11 w-full rounded-xl border border-[#D6CDD3] bg-white px-4 py-2.5 text-sm text-[#40373C] sm:w-auto sm:max-w-xs"
      >
        <option value="">Todos los momentos</option>
        {MOMENTOS.map((momento) => (
          <option key={momento}>{momento}</option>
        ))}
      </select>
      <p role="status" className="text-sm text-[#766C72] sm:ml-auto">
        {loading
          ? 'Cargando…'
          : `${total} ${total === 1 ? 'registro' : 'registros'}${authorized ? (total === 1 ? ' autorizado' : ' autorizados') : ''}`}
      </p>
    </div>
  )
}
