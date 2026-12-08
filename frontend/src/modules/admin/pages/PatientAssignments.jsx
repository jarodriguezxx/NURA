import { useCallback, useEffect, useState } from 'react'
import { request } from '../../../services/api.js'

export default function PatientAssignments({ token }) {
  const [data, setData] = useState({ pacientes: [], nutriologas: [], total: 0 })
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try { setData(await request(`/admin/pacientes?q=${encodeURIComponent(search)}&offset=${offset}`, { token })) }
    catch (failure) { setData({ pacientes: [], nutriologas: [], total: 0 }); setError(failure.message) }
    finally { setLoading(false) }
  }, [token, search, offset])
  useEffect(() => { load() }, [load])
  async function assign(patient) {
    if (!selected[patient.id_usuario] || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await request(`/admin/pacientes/${patient.id_usuario}/nutriologa`, { token, method: 'PUT', body: JSON.stringify({ id_nutriologa: Number(selected[patient.id_usuario]) }) })
      setNotice('Paciente asignada. Su nutrióloga ya puede consultar el expediente y el diario.')
      await load()
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <section className="rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6 dark:bg-[#2a2330] dark:text-[#f1e6ee]" aria-labelledby="patient-assignments-title">
    <h2 id="patient-assignments-title" className="font-serif text-2xl font-bold">Pacientes por nutrióloga</h2>
    <p className="mt-2 text-sm">Asigna cada paciente a una nutrióloga. Sin asignación, ninguna profesional puede consultar su expediente ni su diario. Cada paciente tiene una sola nutrióloga responsable.</p>
    <form className="my-5 flex flex-wrap gap-3" onSubmit={event => { event.preventDefault(); setOffset(0); setSearch(query) }}>
      <label className="grid flex-1 gap-1 text-sm">Buscar paciente<input className="account-input" type="search" maxLength={120} value={query} onChange={event => setQuery(event.target.value)} /></label>
      <button className="account-secondary self-end" type="submit">Buscar</button>
    </form>
    {error && <p role="alert" className="account-error">{error}</p>}
    {notice && <p role="status" className="account-status">{notice}</p>}
    {loading ? <p role="status">Consultando pacientes…</p> : <>
      <p className="mb-3 text-sm">{data.total} pacientes</p>
      <ul className="grid gap-4">{data.pacientes.map(patient => <li key={patient.id_usuario} className="rounded-2xl border border-[#ECE4E7] p-4">
        <p className="font-semibold">{patient.nombre}</p><p className="break-all text-sm">{patient.correo}</p>
        {patient.id_nutriologa ? <p className="mt-3 text-sm">Nutrióloga: <strong>{patient.nutriologa}</strong></p> : <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="grid flex-1 gap-1 text-sm">Nutrióloga para {patient.nombre}<select className="account-input" value={selected[patient.id_usuario] || ''} disabled={busy} onChange={event => setSelected(previous => ({ ...previous, [patient.id_usuario]: event.target.value }))}>
            <option value="">Selecciona una nutrióloga</option>{data.nutriologas.map(person => <option key={person.id_usuario} value={person.id_usuario}>{person.nombre}</option>)}
          </select></label>
          <button type="button" className="account-primary" disabled={busy || !selected[patient.id_usuario]} onClick={() => assign(patient)}>Asignar paciente</button>
        </div>}
      </li>)}</ul>
      {!data.pacientes.length && <p>No hay pacientes para esta búsqueda.</p>}
      <div className="mt-4 flex gap-3"><button type="button" className="account-secondary" disabled={loading || offset === 0} onClick={() => setOffset(value => Math.max(0, value - 50))}>Anterior</button><button type="button" className="account-secondary" disabled={loading || offset + 50 >= data.total} onClick={() => setOffset(value => value + 50)}>Siguiente</button></div>
    </>}
  </section>
}
