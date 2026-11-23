import { useEffect, useRef, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'
import { listPatients } from '../../../services/pacientes.js'
import ExpedientePaciente from './ExpedientePaciente.jsx'

const visitDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(value + 'T12:00:00'))
    : new Intl.DateTimeFormat('es-MX', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(value))
const states = { confirmada: 'Confirmada', pendiente: 'Pendiente', registrada: 'Registrada' }

export default function PatientsSection({ token, appointmentRecord, onBackToAgenda }) {
  const [selected, setSelected] = useState(null)
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('proxima')
  if (appointmentRecord) return <ExpedientePaciente token={token} userId={appointmentRecord.userId}
    initialVisitId={appointmentRecord.visitId} onBack={onBackToAgenda} backLabel="Volver a Agenda y Citas" />
  if (selected !== null)
    return (
      <ExpedientePaciente key={selected} token={token} userId={selected} onBack={() => setSelected(null)} />
    )
  return (
    <PatientsList
      token={token}
      search={search}
      onSearch={setSearch}
      order={order}
      onOrder={setOrder}
      onOpen={setSelected}
    />
  )
}

function PatientsList({ token, search, onSearch, order, onOrder, onOpen }) {
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [retry, setRetry] = useState(0)
  const [moreBusy, setMoreBusy] = useState(false)
  const requestVersion = useRef(0)
  useEffect(() => {
    document.getElementById('patients-title')?.focus()
  }, [])
  useEffect(() => {
    const version = ++requestVersion.current
    setLoading(true)
    setError('')
    const timer = setTimeout(() => {
      listPatients(token, search, order)
        .then((data) => {
          if (version === requestVersion.current) {
            setRows(data.pacientes)
            setTotal(data.total)
            setWarning(data.aviso_agenda)
          }
        })
        .catch((failure) => {
          if (version === requestVersion.current) setError(failure.message)
        })
        .finally(() => {
          if (version === requestVersion.current) setLoading(false)
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      requestVersion.current++
    }
  }, [token, search, order, retry])
  async function more() {
    const version = requestVersion.current
    setMoreBusy(true)
    setError('')
    try {
      const data = await listPatients(token, search, order, rows.length)
      if (version === requestVersion.current) {
        setRows((previous) => [
          ...previous,
          ...data.pacientes.filter((row) => !previous.some((old) => old.id === row.id))
        ])
        setTotal(data.total)
      }
    } catch (failure) {
      if (version === requestVersion.current) setError(failure.message)
    } finally {
      setMoreBusy(false)
    }
  }
  return (
    <section className="mt-6 space-y-6">
      <h1
        id="patients-title"
        tabIndex={-1}
        className="font-serif text-3xl font-semibold text-[#581E4B] lg:text-[44px]"
      >
        Pacientes
      </h1>
      <div className="flex flex-wrap items-end gap-4">
        <div className="relative min-w-0 flex-1 basis-64">
          <label htmlFor="patient-search" className="sr-only">
            Buscar por nombre o correo
          </label>
          <IconSearch size={18} aria-hidden className="absolute left-4 top-3.5 text-[#766C72]" />
          <input
            id="patient-search"
            type="search"
            maxLength={254}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Buscar por nombre o correo"
            className="min-h-12 w-full rounded-xl border border-[#D6CDD3] bg-white py-3 pl-11 pr-4 text-sm"
          />
        </div>
        <div className="w-full sm:w-auto">
          <label htmlFor="patient-order" className="mb-1 block text-xs text-[#766C72]">
            Ordenar por
          </label>
          <select
            id="patient-order"
            value={order}
            onChange={(event) => onOrder(event.target.value)}
            className="min-h-12 w-full rounded-xl border border-[#D6CDD3] bg-white px-4 text-sm sm:w-52"
          >
            <option value="proxima">Próxima cita</option>
            <option value="ultima">Última consulta</option>
            <option value="nombre">Nombre A–Z</option>
          </select>
        </div>
      </div>
      {warning && (
        <p role="status" className="text-sm text-[#766C72]">
          {warning}
        </p>
      )}
      {error && (
        <div>
          <p role="alert" className="text-sm text-[#A02C41]">
            {error}
          </p>
          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="mt-2 text-sm underline"
          >
            Volver a intentar
          </button>
        </div>
      )}
      {loading ? (
        <p role="status" className="py-6 text-sm">
          Consultando pacientes…
        </p>
      ) : (
        !error && (
          <>
            {!rows.length ? (
              <p className="rounded-2xl border border-[#ECE4E7] bg-white p-6 text-sm">
                {search ? 'No hay pacientes para esta búsqueda.' : 'Aún no hay pacientes registradas.'}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#ECE4E7] bg-white">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-[#F5F0F3]">
                    <tr>
                      <th scope="col" className="p-5 font-semibold">
                        Paciente
                      </th>
                      <th scope="col" className="p-5 font-semibold">
                        {order === 'ultima' ? 'Última consulta registrada' : 'Próxima cita'}
                      </th>
                      <th scope="col" className="p-5 font-semibold">
                        Expediente
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((patient) => (
                      <tr key={patient.id} className="border-t border-[#ECE4E7]">
                        <td className="p-5">
                          <strong className="font-medium">{patient.nombre}</strong>
                          <span className="mt-1 block text-xs text-[#766C72]">{patient.correo}</span>
                        </td>
                        <td className="p-5">
                          {order === 'ultima' ? (
                            patient.ultima_consulta ? (
                              visitDate(patient.ultima_consulta)
                            ) : (
                              'Sin consulta registrada'
                            )
                          ) : (
                            <>
                              {patient.proxima_cita ? (
                                <>
                                  <span>{visitDate(patient.proxima_cita.fecha_inicio)}</span>
                                  <span className="mt-1 block text-xs text-[#617223]">
                                    {states[patient.proxima_cita.estado] || patient.proxima_cita.estado}
                                  </span>
                                </>
                              ) : (
                                'Sin cita próxima'
                              )}
                            </>
                          )}
                        </td>
                        <td className="p-5">
                          <button
                            type="button"
                            onClick={() => onOpen(patient.id)}
                            className={
                              patient.id_expediente
                                ? 'min-h-11 rounded-xl border border-[#581E4B] px-4 py-2 text-[#581E4B]'
                                : 'min-h-11 rounded-xl bg-[#581E4B] px-4 py-2 text-white'
                            }
                          >
                            {patient.id_expediente ? 'Ver expediente' : 'Crear expediente'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p role="status" className="text-xs text-[#766C72]">
              {total} {total === 1 ? 'paciente' : 'pacientes'}
            </p>
            {rows.length < total && (
              <button type="button" disabled={moreBusy} onClick={more} className="agenda-primary">
                {moreBusy ? 'Cargando…' : 'Cargar más pacientes'}
              </button>
            )}
          </>
        )
      )}
    </section>
  )
}
