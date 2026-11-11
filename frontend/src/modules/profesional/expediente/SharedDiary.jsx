import { useEffect, useState } from 'react'
import { sharedDiary, sharedDiaryDetail } from '../../../services/diario.js'
import DiaryHistory from '../../paciente/diario/DiaryHistory.jsx'
import DiaryFilters from '../../paciente/diario/DiaryFilters.jsx'

export default function SharedDiary({ token, patientId }) {
  const [filters, setFilters] = useState({ desde: '', hasta: '', momento: '' })
  const [entries, setEntries] = useState([])
  const [total, setTotal] = useState(0)
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    sharedDiary(token, 0, filters, patientId)
      .then((data) => {
        if (active) {
          setEntries(data.entradas)
          setTotal(data.total)
        }
      })
      .catch((failure) => {
        if (active) setError(failure.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token, retry, filters, patientId])
  async function open(entry) {
    setLoading(true)
    setError('')
    try {
      setSelected({
        ...(await sharedDiaryDetail(token, entry.id, patientId)),
        pacienteNombre: entry.pacienteNombre
      })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setLoading(false)
    }
  }
  async function more() {
    setLoading(true)
    setError('')
    try {
      const data = await sharedDiary(token, entries.length, filters, patientId)
      setEntries((previous) => [
        ...previous,
        ...data.entradas.filter((item) => !previous.some((old) => old.id === item.id))
      ])
      setTotal(data.total)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setLoading(false)
    }
  }
  if (selected)
    return (
      <DiaryHistory
        key={selected.id}
        entries={[selected]}
        initialSelectedId={selected.id}
        readOnly
        onBack={() => {
          setSelected(null)
          setRetry((value) => value + 1)
        }}
      />
    )
  return (
    <section className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          disabled={loading}
          onClick={() => setRetry((value) => value + 1)}
          className="text-sm font-semibold text-[#581E4B]"
        >
          Actualizar
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-[#A02C41]">
          {error}
        </p>
      )}
      <DiaryHistory
        entries={entries}
        loading={loading}
        readOnly
        embedded
        onOpen={open}
        filtered={Boolean(filters.desde || filters.hasta || filters.momento)}
        controls={
          <DiaryFilters filters={filters} onChange={setFilters} loading={loading} total={total} />
        }
      />
      {entries.length < total && (
        <button type="button" disabled={loading} onClick={more} className="agenda-primary">
          Cargar más registros
        </button>
      )}
      <p className="text-xs text-[#766C72]">El diario de esta paciente se comparte automáticamente contigo.</p>
    </section>
  )
}
