import { useEffect, useRef, useState } from 'react'
import HungerEmotionsDiary from '../pages/HungerEmotionsDiary.jsx'
import DiaryHistory from './DiaryHistory.jsx'
import DiaryFilters from './DiaryFilters.jsx'
import { deleteDiary, listDiary, saveDiary } from '../../../services/diario.js'

export default function DiarySection({ token, Home }) {
  return <DiaryAccount token={token} Home={Home} />
}

function DiaryAccount({ token, Home }) {
  const [filters, setFilters] = useState({ desde: '', hasta: '', momento: '' })
  const [entries, setEntries] = useState([])
  const [total, setTotal] = useState(0)
  const [view, setView] = useState('inicio')
  const [editing, setEditing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState(false)
  const loadingMore = useRef(false)
  // Refrescar entradas cuando se retoma a la lista, tras retry, o cuando se muestra el inicio.
  // Se omite al abrir el formulario de registro para no "refrescar constantemente" por renovación de sesión.
  useEffect(() => {
    if (view === 'registro') return
    let active = true
    setLoading(true)
    setError('')
    listDiary(token, 0, filters).then(data => {
      if (active) { setEntries(data.entradas); setTotal(data.total) }
    }).catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, retry, filters, view])

  async function save(entry, solicitud) {
    const saved = await saveDiary(token, entry, solicitud)
    setEntries(previous => [saved, ...previous.filter(item => item.id !== saved.id)])
    if (!entry.id) setTotal(previous => previous + 1)
  }

  async function remove(id) {
    if (loadingMore.current) return
    loadingMore.current = true
    setBusy(true)
    setError('')
    try {
      await deleteDiary(token, id)
      setEntries(previous => previous.filter(item => item.id !== id))
      setTotal(previous => previous - 1)
    } catch (failure) { setError(failure.message) }
    finally { loadingMore.current = false; setBusy(false) }
  }

  async function more() {
    if (loadingMore.current) return
    loadingMore.current = true
    setBusy(true)
    setError('')
    try {
      const data = await listDiary(token, entries.length, filters)
      setEntries(previous => [...previous, ...data.entradas.filter(item => !previous.some(old => old.id === item.id))])
      setTotal(data.total)
    } catch (failure) { setError(failure.message) }
    finally { loadingMore.current = false; setBusy(false) }
  }

  function newEntry() { setEditing(null); setView('registro') }
  function resetFilters() { setFilters({ desde: '', hasta: '', momento: '' }) }
  if (loading && view !== 'historial') return <p role="status">Cargando tu diario…</p>
  if (error && !entries.length && view === 'inicio') return <div><p role="alert">{error}</p><button className="agenda-primary mt-4" onClick={() => setRetry(value => value + 1)}>Volver a intentar</button></div>
  return <div className="diary">
    {error && <p role="alert" className="diary-danger mb-4">{error}</p>}
    {view === 'registro' ? <HungerEmotionsDiary key={editing?.id || 'nuevo'} initialEntry={editing}
      onBack={() => setView(editing ? 'historial' : 'inicio')} onSaved={save}
      onViewHistory={() => { resetFilters(); setView('historial') }} />
      : view === 'historial' ? <>
        <DiaryHistory controls={<DiaryFilters filters={filters} onChange={setFilters} loading={loading} busy={busy} total={total} />} loading={loading} filtered={Boolean(filters.desde || filters.hasta || filters.momento)} entries={entries} onBack={() => { resetFilters(); setView('inicio') }}
          onEdit={entry => { setEditing(entry); setView('registro') }} onDelete={remove} busy={busy} />
        {!loading && entries.length < total && <button disabled={busy} className="agenda-primary mt-5" onClick={more}>{busy ? 'Cargando…' : 'Cargar más registros'}</button>}
      </> : <Home entries={entries} total={total} onRegister={newEntry} onHistory={() => setView('historial')} />}
  </div>
}
