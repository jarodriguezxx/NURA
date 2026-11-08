import { useEffect, useRef, useState } from 'react'
import { IconArrowLeft } from '@tabler/icons-react'
import { useUnsavedChanges } from '../../../components/UnsavedChanges.jsx'
import {
  addPatientNote,
  patientAppointments,
  patientNotes,
  patientRecord,
  savePatientRecord,
  savePatientGeneralDetails
} from '../../../services/pacientes.js'
import SharedDiary from './SharedDiary.jsx'

const card = 'rounded-2xl border border-[#ECE4E7] bg-white p-5 sm:p-7'
const input = 'mt-2 block w-full rounded-xl border border-[#D6CDD3] bg-white p-3 text-sm text-[#40373C]'
const dateLabel = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(value + 'T12:00:00'))
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
const assessmentFields = [
  ['motivo_consulta', 'Motivo de consulta', 4000],
  ['objetivo', 'Objetivo acordado', 4000],
  ['antecedentes', 'Antecedentes y medicamentos', 10000],
  ['alergias', 'Alergias e intolerancias', 4000],
  ['habitos', 'Hábitos de alimentación', 4000]
]
const basicMeasurements = [
  ['peso', 'Peso (kg)'],
  ['estatura', 'Estatura (cm)']
]
const additionalMeasurements = [
  ['cintura', 'Cintura (cm)'],
  ['cadera', 'Cadera (cm)'],
  ['ombligo', 'Contorno a la altura del ombligo (cm)'],
  ['brazo', 'Brazo (cm)'],
  ['pecho', 'Pecho (cm)'],
  ['grasa_corporal', 'Grasa corporal (%)', 0, 100],
  ['grasa_visceral', 'Grasa visceral (índice del equipo)', 0],
  ['edad_metabolica', 'Edad metabólica (años)', 1, 150, 1]
]
const measurementFields = [...basicMeasurements, ...additionalMeasurements]

const states = {
  confirmada: 'Confirmada',
  pendiente: 'Pendiente',
  cancelada: 'Cancelada',
  completada: 'Completada',
  registrada: 'Registrada'
}

function usePendingChanges(dirty, busy) {
  const { setDirty, requestLeave } = useUnsavedChanges()
  useEffect(() => {
    setDirty(dirty, busy)
    function beforeUnload(event) {
      if (dirty || busy) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      setDirty(false)
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [dirty, busy, setDirty])
  return { requestLeave, setDirty }
}

export default function ExpedientePaciente({ token, userId, onBack }) {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('Información')
  const [editing, setEditing] = useState(false)
  const [editingGeneral, setEditingGeneral] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState(0)
  const { requestLeave } = useUnsavedChanges()
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    patientRecord(token, userId)
      .then((result) => {
        if (active) setData(result)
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
  }, [token, userId, retry])
  useEffect(() => {
    if (!loading) document.getElementById('patient-record-title')?.focus()
  }, [loading])
  function saved(result) {
    setData(result)
    setEditing(false)
    requestAnimationFrame(() => document.getElementById('patient-record-title')?.focus())
    setMessage(
      result.ya_existia
        ? 'El expediente ya existía. Revisa su información antes de editarlo.'
        : 'Valoración nutricional guardada.'
    )
  }
  return (
    <section className="mt-6 space-y-6">
      <button
        type="button"
        onClick={() => requestLeave(onBack)}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#581E4B]"
      >
        <IconArrowLeft size={18} aria-hidden /> Volver a pacientes
      </button>
      {loading ? (
        <p role="status">Consultando expediente…</p>
      ) : error ? (
        <div>
          <p role="alert" className="text-sm text-[#A02C41]">
            {error}
          </p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 underline">
            Volver a intentar
          </button>
        </div>
      ) : (
        data && (
          <>
            <header>
              <h1
                id="patient-record-title"
                tabIndex={-1}
                className="font-serif text-3xl font-semibold text-[#581E4B] lg:text-[40px]"
              >
                Expediente de {data.paciente.nombre}
              </h1>
              <p className="mt-2 text-xs text-[#766C72]">
                P-{data.paciente.id_paciente}
                {!data.expediente && ' · Nuevo expediente'}
              </p>
            </header>
            {data.expediente && (
              <nav
                aria-label="Secciones del expediente"
                className="flex flex-wrap gap-6 border-b border-[#ECE4E7]"
              >
                {['Información', 'Consultas', 'Notas', 'Diario'].map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={tab === name}
                    onClick={() => {
                      if (tab !== name)
                        requestLeave(() => {
                          setTab(name)
                          setEditing(false)
                          setEditingGeneral(false)
                          setMessage('')
                        })
                    }}
                    className={
                      'min-h-12 border-b-2 px-1 text-sm ' +
                      (tab === name
                        ? 'border-[#581E4B] font-semibold text-[#581E4B]'
                        : 'border-transparent text-[#766C72]')
                    }
                  >
                    {name}
                  </button>
                ))}
              </nav>
            )}
            {message && (
              <p role="status" className="text-sm text-[#617223]">
                {message}
              </p>
            )}
            {tab === 'Información' && (
              <>
                {editingGeneral ? (
                  <GeneralDetailsEditor
                    token={token}
                    userId={userId}
                    patient={data.paciente}
                    onCancel={() => setEditingGeneral(false)}
                    onSaved={(patient) => {
                      setData((previous) => ({ ...previous, paciente: patient }))
                      setEditingGeneral(false)
                      setMessage('Datos generales guardados.')
                      requestAnimationFrame(() => document.getElementById('patient-record-title')?.focus())
                    }}
                  />
                ) : (
                  <section className={card}>
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="font-serif text-xl font-semibold text-[#581E4B]">Datos generales</h2>
                      <button
                        type="button"
                        className="min-h-11 rounded-xl border border-[#D6CDD3] px-4 text-sm text-[#581E4B]"
                        onClick={() =>
                          requestLeave(() => {
                            setEditing(false)
                            setEditingGeneral(true)
                            setMessage('')
                          })
                        }
                      >
                        Editar datos generales
                      </button>
                    </div>
                    <dl className="mt-5 grid gap-5 sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-[#766C72]">Nombre</dt>
                        <dd className="mt-1 text-sm">{data.paciente.nombre}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#766C72]">Correo electrónico</dt>
                        <dd className="mt-1 break-all text-sm">{data.paciente.correo}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#766C72]">Teléfono</dt>
                        <dd className="mt-1 text-sm">{data.paciente.telefono || 'Sin registrar'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#766C72]">Fecha de nacimiento y edad</dt>
                        <dd className="mt-1 text-sm">
                          {data.paciente.fecha_nacimiento
                            ? `${dateLabel(data.paciente.fecha_nacimiento)} · ${ageInYears(data.paciente.fecha_nacimiento)} años`
                            : 'Sin registrar'}
                        </dd>
                      </div>
                      {data.expediente && (
                        <div>
                          <dt className="text-xs text-[#766C72]">Expediente creado</dt>
                          <dd className="mt-1 text-sm">
                            {data.expediente.creado_en
                              ? dateLabel(data.expediente.creado_en)
                              : 'Fecha no registrada'}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </section>
                )}
                {!editingGeneral &&
                  (editing || !data.expediente ? (
                    <RecordEditor
                      key={data.expediente?.version || 'nuevo'}
                      token={token}
                      userId={userId}
                      record={data.expediente}
                      onSaved={saved}
                      onCancel={() => (data.expediente ? setEditing(false) : onBack())}
                      onReload={() => {
                        setEditing(false)
                        setRetry((value) => value + 1)
                      }}
                    />
                  ) : (
                    <section className={card}>
                      <div className="flex items-center justify-between gap-4">
                        <h2 className="font-serif text-xl font-semibold text-[#581E4B]">
                          Valoración nutricional
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(true)
                            setMessage('')
                          }}
                          className="min-h-11 rounded-xl border border-[#D6CDD3] px-4 text-sm text-[#581E4B]"
                        >
                          Editar valoración
                        </button>
                      </div>
                      <dl className="mt-5 grid gap-5 sm:grid-cols-2">
                        {assessmentFields.map(([key, label]) => (
                          <div key={key}>
                            <dt className="text-xs text-[#766C72]">{label}</dt>
                            <dd className="mt-2 whitespace-pre-wrap text-sm">
                              {data.expediente[key] || 'Sin registrar'}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <MeasurementHistory record={data.expediente} measurements={data.mediciones} />
                    </section>
                  ))}
              </>
            )}
            {tab === 'Consultas' && (
              <Consultations key={userId} token={token} userId={userId} patientName={data.paciente.nombre} />
            )}
            {tab === 'Notas' && <Notes key={userId} token={token} userId={userId} />}
            {tab === 'Diario' && (
              <SharedDiary
                key={data.paciente.id_paciente}
                token={token}
                patientId={data.paciente.id_paciente}
              />
            )}
          </>
        )
      )}
    </section>
  )
}

function ageInYears(birthDate) {
  const [year, month, day] = birthDate.split('-').map(Number)
  const today = new Date()
  const birthdayPending =
    today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)
  return today.getFullYear() - year - Number(birthdayPending)
}

function GeneralDetailsEditor({ token, userId, patient, onSaved, onCancel }) {
  const baseline = useRef({
    nombre: patient.nombre,
    telefono: patient.telefono || '',
    fecha_nacimiento: patient.fecha_nacimiento || ''
  })
  const [form, setForm] = useState(baseline.current)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const changes = Object.fromEntries(
    Object.entries(form).filter(([field, value]) => value !== baseline.current[field])
  )
  const dirty = Object.keys(changes).length > 0
  const { requestLeave, setDirty } = usePendingChanges(dirty, busy)

  async function save(event) {
    event.preventDefault()
    if (!dirty || busy) return
    if (changes.fecha_nacimiento === '') changes.fecha_nacimiento = null
    setBusy(true)
    setError('')
    try {
      const updated = await savePatientGeneralDetails(token, userId, changes)
      setDirty(false)
      onSaved(updated)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className={card}>
      <h2 className="font-serif text-xl font-semibold text-[#581E4B]">Datos generales</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="general-name" className="text-sm">
            Nombre
          </label>
          <input
            id="general-name"
            required
            minLength={2}
            maxLength={120}
            value={form.nombre}
            onChange={(event) => setForm({ ...form, nombre: event.target.value })}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="general-birth" className="text-sm">
            Fecha de nacimiento
          </label>
          <input
            id="general-birth"
            type="date"
            value={form.fecha_nacimiento}
            onChange={(event) => setForm({ ...form, fecha_nacimiento: event.target.value })}
            className={input}
          />
        </div>
        <div>
          <label htmlFor="general-phone" className="text-sm">
            Teléfono de contacto
          </label>
          <input
            id="general-phone"
            type="tel"
            maxLength={20}
            value={form.telefono}
            onChange={(event) => setForm({ ...form, telefono: event.target.value })}
            className={input}
          />
        </div>
        <div>
          <span className="text-sm">Correo de la cuenta</span>
          <p className="mt-2 break-all text-sm">{patient.correo}</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-[#A02C41]">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => requestLeave(onCancel)}
          className="rounded-xl border border-[#D6CDD3] px-4 py-3 text-sm"
        >
          Cancelar
        </button>
        <button disabled={busy || !dirty} className="agenda-primary">
          {busy ? 'Guardando…' : 'Guardar datos generales'}
        </button>
      </div>
    </form>
  )
}

function MeasurementHistory({ record, measurements }) {
  const hasPrevious = record.peso != null || record.estatura != null
  return (
    <details className="mt-6 rounded-xl border border-[#ECE4E7] p-4">
      <summary className="cursor-pointer text-sm font-semibold text-[#581E4B]">
        Historial de mediciones
      </summary>
      {!measurements.length && !hasPrevious && (
        <p className="mt-3 text-sm text-[#766C72]">Todavía no hay mediciones registradas.</p>
      )}
      {measurements.map((measurement) => (
        <div key={measurement.id_medicion} className="mt-4 border-t border-[#ECE4E7] pt-3">
          <h3 className="text-sm font-semibold">{dateLabel(measurement.fecha)}</h3>
          <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {measurementFields
              .filter(([key]) => measurement[key] != null)
              .map(([key, label]) => (
                <div key={key}>
                  <dt className="text-xs text-[#766C72]">{label}</dt>
                  <dd className="text-sm">{measurement[key]}</dd>
                </div>
              ))}
          </dl>
        </div>
      ))}
      {hasPrevious && (
        <div className="mt-4 border-t border-[#ECE4E7] pt-3">
          <h3 className="text-sm font-semibold">Mediciones previas sin fecha</h3>
          <p className="mt-2 text-sm">
            {record.peso != null && `Peso: ${record.peso} · `}Estatura: {record.estatura ?? 'Sin registrar'}
          </p>
        </div>
      )}
    </details>
  )
}

function RecordEditor({ token, userId, record, onSaved, onCancel, onReload }) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(assessmentFields.map(([key]) => [key, record?.[key] || '']))
  )
  const [measurement, setMeasurement] = useState({})
  const basicDetails = useRef(null)
  const measurementDate = useRef(null)
  const baseline = useRef(JSON.stringify(form))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hasMeasurement = measurementFields.some(([key]) => measurement[key])
  const { requestLeave, setDirty } = usePendingChanges(
    JSON.stringify(form) !== baseline.current || hasMeasurement || Boolean(measurement.fecha),
    busy
  )
  async function save(event) {
    event.preventDefault()
    if (busy) return
    if (hasMeasurement && !measurement.fecha) {
      basicDetails.current.open = true
      measurementDate.current.focus()
      setError('Ingresa la fecha de medición.')
      return
    }
    if (measurement.fecha && !hasMeasurement) {
      setError('Ingresa al menos una medida o borra la fecha para guardar sin mediciones.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const data = { ...form }
      if (hasMeasurement) {
        data.medicion = Object.fromEntries(Object.entries(measurement).filter(([, value]) => value !== ''))
      }
      const result = await savePatientRecord(token, userId, data, record?.version)
      setDirty(false)
      onSaved(result)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  function renderMeasurement([key, label, min = 0.01, max = 999.99, step = 0.01]) {
    return (
      <label key={key} className="text-sm">
        {label}
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={measurement[key] ?? ''}
          onChange={(event) => setMeasurement({ ...measurement, [key]: event.target.value })}
          className={input}
        />
      </label>
    )
  }

  const today = new Date()
  const maxDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-')

  return (
    <form onSubmit={save} className={card}>
      <h2 className="font-serif text-xl font-semibold text-[#581E4B]">Valoración nutricional</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {assessmentFields.map(([key, label, maxLength]) => (
          <label key={key} className={`text-sm ${key === 'habitos' ? 'sm:col-span-2' : ''}`}>
            {label}
            <textarea
              rows={2}
              maxLength={maxLength}
              value={form[key]}
              onChange={(event) => setForm({ ...form, [key]: event.target.value })}
              className={input}
            />
          </label>
        ))}
      </div>
      <details
        ref={basicDetails}
        className="mt-6 rounded-xl border border-[#ECE4E7] bg-[#FAF5F7] p-4"
        onInvalid={(event) => { event.currentTarget.open = true }}
      >
        <summary className="cursor-pointer text-sm font-semibold text-[#581E4B]">
          Mediciones <span className="ml-2 font-normal">Opcional</span>
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {basicMeasurements.map(renderMeasurement)}
          <label className="text-sm">
            Fecha de medición
            <input
              ref={measurementDate}
              type="date"
              max={maxDate}
              value={measurement.fecha ?? ''}
              onChange={(event) => setMeasurement({ ...measurement, fecha: event.target.value })}
              className={input}
            />
          </label>
        </div>
      </details>
      <details
        className="mt-3 rounded-xl border border-[#ECE4E7] bg-[#FAF5F7] p-4"
        onInvalid={(event) => { event.currentTarget.open = true }}
      >
        <summary className="cursor-pointer text-sm font-semibold text-[#581E4B]">
          Mediciones adicionales
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {additionalMeasurements.map(renderMeasurement)}
        </div>
      </details>
      {error && (
        <div className="mt-4">
          <p role="alert" className="text-sm text-[#A02C41]">
            {error}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => requestLeave(onReload)}
            className="mt-2 text-sm underline"
          >
            Volver a consultar expediente
          </button>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => requestLeave(onCancel)}
          className="rounded-xl border border-[#D6CDD3] px-4 py-3 text-sm"
        >
          Cancelar
        </button>
        <button disabled={busy} className="agenda-primary">
          {busy ? 'Guardando…' : 'Guardar valoración'}
        </button>
      </div>
    </form>
  )
}

const visitModality = {
  virtual: 'En línea',
  presencial: 'Presencial'
}

function Consultations({ token, userId, patientName }) {
  const [selected, setSelected] = useState(null)
  const detailTrigger = useRef(null)
  function backToList() {
    setSelected(null)
    requestAnimationFrame(() => document.getElementById(`consultation-${detailTrigger.current}`)?.focus())
  }
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    patientAppointments(token, userId)
      .then((data) => {
        if (active) setRows(data.citas)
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
  }, [token, userId, retry])
  if (selected) {
    return (
      <ConsultationDetail
        token={token}
        userId={userId}
        patientName={patientName}
        visit={selected}
        onBack={backToList}
      />
    )
  }
  return (
    <section className="space-y-4">
      {loading && <p role="status">Consultando citas y consultas…</p>}
      {error && (
        <div>
          <p role="alert" className="text-sm text-[#A02C41]">
            {error}
          </p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-2 underline">
            Volver a intentar
          </button>
        </div>
      )}
      {!loading && !error && !rows.length && (
        <p className={card + ' text-sm'}>No hay citas o consultas registradas para esta paciente.</p>
      )}
      {rows.map((row) => (
        <article key={row.id_cita} className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <strong className="text-sm">{dateLabel(row.fecha_inicio)}</strong>
            <span className="text-xs text-[#617223]">{states[row.estado] || row.estado}</span>
          </div>
          <p className="mt-2 text-sm text-[#766C72]">
            {visitModality[row.modalidad] || 'Modalidad sin especificar'}
          </p>
          {row.consulta_registrada && (
            <p className="mt-2 text-xs text-[#766C72]">
              Consulta registrada · {dateLabel(row.consulta_registrada)}
            </p>
          )}
          <button
            id={`consultation-${row.id_cita}`}
            type="button"
            onClick={() => {
              detailTrigger.current = row.id_cita
              setSelected(row)
            }}
            className="mt-3 min-h-11 rounded-xl border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B]"
          >
            Ver detalle
          </button>
        </article>
      ))}
    </section>
  )
}

const followUpLabels = ['Qué se revisó', 'Acuerdos con la paciente', 'Qué retomar en la próxima cita']

function ConsultationDetail({ token, userId, patientName, visit, onBack }) {
  const title = useRef(null)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [history, setHistory] = useState({ notas: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const { requestLeave } = useUnsavedChanges()
  const canRecord = visit.estado === 'completada' || Boolean(visit.consulta_registrada)

  useEffect(() => { title.current?.focus() }, [])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    patientNotes(token, userId, 0, visit.id_cita)
      .then((result) => { if (active) setHistory(result) })
      .catch((failure) => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, userId, visit.id_cita, retry])

  async function more() {
    setLoading(true)
    setError('')
    try {
      const result = await patientNotes(token, userId, history.notas.length, visit.id_cita)
      setHistory({
        total: result.total,
        notas: [...history.notas, ...result.notas.filter((note) =>
          !history.notas.some((existing) => existing.id_nota === note.id_nota))]
      })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-5">
      <button type="button" onClick={() => requestLeave(onBack)} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#581E4B]">
        <IconArrowLeft size={18} aria-hidden /> Volver a consultas
      </button>
      <header>
        <h2 ref={title} tabIndex={-1} className="font-serif text-3xl font-semibold text-[#581E4B]">
          Detalle de la consulta
        </h2>
        <p className="mt-2 text-sm font-semibold">{patientName}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECE4E7] bg-white px-4 py-3 text-sm">
          <span>{dateLabel(visit.fecha_inicio)} · {visitModality[visit.modalidad] || 'Modalidad sin especificar'}</span>
          <span className="rounded-full bg-[#E8EDD9] px-3 py-1 text-xs text-[#52621D]">
            {states[visit.estado] || visit.estado}
          </span>
        </div>
      </header>
      {editing ? (
        <FollowUpForm
          token={token}
          userId={userId}
          visitId={visit.id_cita}
          onCancel={() => {
            setEditing(false)
            requestAnimationFrame(() => document.getElementById('register-follow-up')?.focus())
          }}
          onSaved={() => {
            setEditing(false)
            setSaved(true)
            setRetry((value) => value + 1)
            title.current?.focus()
          }}
        />
      ) : canRecord && (
        <button id="register-follow-up" type="button" className="agenda-primary" onClick={() => {
          setSaved(false)
          setEditing(true)
        }}>
          Registrar seguimiento
        </button>
      )}
      {saved && <p role="status" className="text-sm text-[#617223]">Seguimiento guardado.</p>}
      <section className="space-y-3" aria-label="Notas de la consulta">
        <h3 className="font-serif text-xl font-semibold text-[#581E4B]">Notas de la consulta</h3>
        {loading && <p role="status" className="text-sm">Consultando notas…</p>}
        {error && (
          <div>
            <p role="alert" className="text-sm text-[#A02C41]">{error}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-2 underline">
              Volver a consultar notas
            </button>
          </div>
        )}
        {!loading && !error && !history.notas.length && (
          <p className="text-sm text-[#766C72]">Esta consulta todavía no tiene notas.</p>
        )}
        {history.notas.map((note) => <NoteCard key={note.id_nota} note={note} />)}
        {history.notas.length < history.total && (
          <button type="button" disabled={loading} onClick={more} className="agenda-primary">
            Cargar más notas
          </button>
        )}
      </section>
    </section>
  )
}

function FollowUpForm({ token, userId, visitId, onCancel, onSaved }) {
  const [fields, setFields] = useState(['', '', ''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef(null)
  const { requestLeave, setDirty } = usePendingChanges(fields.some(Boolean), busy)

  async function save(event) {
    event.preventDefault()
    if (busy || !fields[0].trim()) return
    setBusy(true)
    setError('')
    requestId.current ??= crypto.randomUUID()
    const sections = fields.flatMap((value, index) =>
      value.trim() ? [`${followUpLabels[index]}\n${value.trim()}`] : []
    )
    try {
      await addPatientNote(token, userId, {
        texto: ['Seguimiento de consulta', ...sections].join('\n\n'),
        id_cita: visitId,
        solicitud: requestId.current
      })
      setDirty(false)
      onSaved()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className={card}>
      <h3 className="font-serif text-xl font-semibold text-[#581E4B]">Registrar seguimiento</h3>
      {followUpLabels.map((label, index) => (
        <div key={label} className="mt-4">
          <label htmlFor={`follow-up-${index}`} className="text-sm font-semibold">
            {label}
          </label>
          <textarea
            id={`follow-up-${index}`}
            rows={3}
            maxLength={1500}
            required={index === 0}
            autoFocus={index === 0}
            disabled={busy}
            value={fields[index]}
            onChange={(event) => setFields(fields.map((value, position) =>
              position === index ? event.target.value : value))}
            className={input}
          />
        </div>
      ))}
      {error && <p role="alert" className="mt-4 text-sm text-[#A02C41]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" disabled={busy} onClick={() => requestLeave(onCancel)} className="rounded-xl border border-[#D6CDD3] px-4 py-3 text-sm">
          Cancelar
        </button>
        <button disabled={busy || !fields[0].trim()} className="agenda-primary">
          {busy ? 'Guardando…' : 'Guardar seguimiento'}
        </button>
      </div>
    </form>
  )
}

function NoteCard({ note }) {
  return (
    <article className={card}>
      <p className="whitespace-pre-wrap text-sm">{note.texto}</p>
      <p className="mt-3 text-xs text-[#766C72]">
        {note.autor_nombre} · {dateLabel(note.creada_en)}
        {note.id_cita && ` · Cita ${note.id_cita}`}
      </p>
    </article>
  )
}

function Notes({ token, userId }) {
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [visits, setVisits] = useState([])
  const [text, setText] = useState('')
  const [visitId, setVisitId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [retry, setRetry] = useState(0)
  const requestId = useRef(crypto.randomUUID())
  const { setDirty } = usePendingChanges(Boolean(text || visitId), busy)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setWarning('')
    Promise.allSettled([patientNotes(token, userId), patientAppointments(token, userId)]).then(
      ([notes, appointments]) => {
        if (!active) return
        if (notes.status === 'fulfilled') {
          setRows(notes.value.notas)
          setTotal(notes.value.total)
          setLoaded(true)
        } else setError(notes.reason.message)
        if (appointments.status === 'fulfilled') setVisits(appointments.value.citas)
        else setWarning('La agenda no está disponible. Puedes guardar una nota general.')
        setLoading(false)
      }
    )
    return () => {
      active = false
    }
  }, [token, userId, retry])
  async function save(event) {
    event.preventDefault()
    if (busy || !text.trim()) return
    setBusy(true)
    setError('')
    try {
      const note = await addPatientNote(token, userId, {
        texto: text,
        id_cita: visitId ? Number(visitId) : null,
        solicitud: requestId.current
      })
      setRows((previous) => [note, ...previous.filter((row) => row.id_nota !== note.id_nota)])
      if (!rows.some((row) => row.id_nota === note.id_nota)) setTotal((value) => value + 1)
      setText('')
      setVisitId('')
      setDirty(false)
      requestId.current = crypto.randomUUID()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  async function more() {
    setBusy(true)
    setError('')
    try {
      const data = await patientNotes(token, userId, rows.length)
      setRows((previous) => [
        ...previous,
        ...data.notas.filter((note) => !previous.some((old) => old.id_nota === note.id_nota))
      ])
      setTotal(data.total)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="space-y-5">
      <form onSubmit={save} className={card}>
        <h2 className="font-serif text-xl font-semibold text-[#581E4B]">Agregar nota</h2>
        <div className="mt-4">
          <label htmlFor="record-note-visit" className="text-sm">
            Consulta relacionada
          </label>
          <select
            id="record-note-visit"
            value={visitId}
            onChange={(event) => setVisitId(event.target.value)}
            className={input}
          >
            <option value="">Nota general</option>
            {visits.map((visit) => (
              <option key={visit.id_cita} value={visit.id_cita}>
                {dateLabel(visit.fecha_inicio)}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-4">
          <label htmlFor="record-note" className="text-sm">
            Observaciones
          </label>
          <textarea
            id="record-note"
            rows={4}
            maxLength={5000}
            required
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={input}
          />
        </div>
        <button disabled={busy || loading || !loaded || !text.trim()} className="agenda-primary mt-5">
          {busy ? 'Guardando…' : 'Guardar nota'}
        </button>
      </form>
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
            disabled={busy}
            onClick={() => setRetry((value) => value + 1)}
            className="mt-2 text-sm underline"
          >
            Volver a consultar notas
          </button>
        </div>
      )}
      {loading && <p role="status">Consultando notas…</p>}
      {!loading && !error && !rows.length && (
        <p className="text-sm text-[#766C72]">Todavía no hay notas en este expediente.</p>
      )}
      {rows.map((note) => <NoteCard key={note.id_nota} note={note} />)}
      {rows.length < total && (
        <button type="button" disabled={busy} onClick={more} className="agenda-primary">
          Cargar más notas
        </button>
      )}
    </section>
  )
}
