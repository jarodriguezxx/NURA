import { useRef, useState } from 'react'
import { usePendingChanges } from '../../../components/UnsavedChanges.jsx'
import { addPatientNote, generatePatientSummary } from '../../../services/pacientes.js'

const sourceLabels = {
  seguimientos: 'Notas de seguimiento',
  diario: 'Diario compartido'
}

function recentPeriod() {
  const until = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Mazatlan' }).format(new Date())
  const since = new Date(until + 'T00:00:00Z')
  since.setUTCDate(since.getUTCDate() - 89)
  return { desde: since.toISOString().slice(0, 10), hasta: until }
}

export default function SummaryPanel({ token, userId, enabled, provider, card, input }) {
  const [period, setPeriod] = useState(recentPeriod)
  const [sources, setSources] = useState(['seguimientos'])
  const [focus, setFocus] = useState('general')
  const [instructions, setInstructions] = useState('')
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const requestId = useRef(null)
  const { requestLeave, setDirty } = usePendingChanges(Boolean(draft), Boolean(busy))

  async function generate() {
    setBusy('generating')
    setSaved(false)
    setError('')
    try {
      const result = await generatePatientSummary(token, userId, {
        ...period, fuentes: sources, enfoque: focus, indicaciones: instructions.trim()
      })
      requestId.current = crypto.randomUUID()
      setDraft({ ...result, ...period })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy('')
    }
  }

  async function approve() {
    if (!draft?.borrador.trim() || busy) return
    setBusy('saving')
    setError('')
    const note = [
      'Resumen con IA revisado por la nutrióloga',
      `Periodo: ${draft.desde} a ${draft.hasta}`,
      ...Object.entries(draft.fuentes).filter(([, dates]) => dates.length)
        .map(([kind, dates]) => `${sourceLabels[kind]}: ${dates.join(', ')}`),
      draft.borrador.trim()
    ].join('\n\n')
    try {
      await addPatientNote(token, userId, { texto: note, solicitud: requestId.current })
      setDraft(null)
      setDirty(false)
      setSaved(true)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <section className={card} aria-labelledby="summary-title">
      <h2 id="summary-title" className="font-serif text-xl font-semibold text-[#581E4B]">Resumen con IA</h2>
      <p className="mt-2 text-sm text-[#766C72]">
        Elige qué revisar y qué quieres destacar. Revísalo antes de guardar el borrador en el expediente.
      </p>
      {!enabled ? (
        <p className="mt-4 rounded-xl bg-[#F1ECEF] p-3 text-sm">
          El resumen con IA no está disponible por el momento. Puedes continuar registrando las notas de tus consultas.
        </p>
      ) : (
        <form className="mt-5" onSubmit={(event) => {
          event.preventDefault()
          if (!busy && sources.length) requestLeave(generate)
        }}>
          {provider === 'groq' && (
            <p className="mb-4 rounded-xl bg-[#F1ECEF] p-3 text-sm">
              Al generar, los textos seleccionados se enviarán a Groq para preparar el borrador.
              Se ocultan el nombre registrado, el correo y el teléfono; evita incluir otros datos que identifiquen a la paciente.
              Revisa y corrige el resultado antes de guardarlo.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Desde
              <input className={input} type="date" value={period.desde} max={period.hasta} required
                disabled={Boolean(busy)} onChange={(event) => setPeriod({ ...period, desde: event.target.value })} />
            </label>
            <label className="text-sm">
              Hasta
              <input className={input} type="date" value={period.hasta} min={period.desde} required
                disabled={Boolean(busy)} onChange={(event) => setPeriod({ ...period, hasta: event.target.value })} />
            </label>
          </div>
          <fieldset className="mt-4 space-y-2 text-sm">
            <legend className="mb-2 font-semibold">Fuentes del resumen</legend>
            {Object.entries(sourceLabels).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={sources.includes(key)} disabled={Boolean(busy)}
                  onChange={(event) => setSources(event.target.checked
                    ? [...sources, key] : sources.filter((source) => source !== key))} />
                {label}
              </label>
            ))}
            <p className="text-[#766C72]">El resumen puede incluir registros del diario de esta paciente dentro del periodo seleccionado.</p>
            {!sources.length && <p>Selecciona al menos una fuente.</p>}
          </fieldset>
          <label className="mt-4 block text-sm">
            Enfoque del resumen
            <select className={input} value={focus} disabled={Boolean(busy)}
              onChange={(event) => setFocus(event.target.value)}>
              <option value="general">Resumen general</option>
              <option value="habitos">Hábitos y emociones</option>
              <option value="acuerdos">Acuerdos y próxima cita</option>
            </select>
          </label>
          <label className="mt-4 block text-sm">
            ¿Qué quieres destacar? (opcional)
            <textarea className={input} rows={2} maxLength={250} value={instructions} disabled={Boolean(busy)}
              placeholder="Por ejemplo, destaca cómo se sintió durante las comidas."
              onChange={(event) => setInstructions(event.target.value)} />
          </label>
          <button type="submit" className="agenda-primary mt-4" disabled={Boolean(busy) || !sources.length}>
            {busy === 'generating' ? 'Generando…' : 'Generar resumen'}
          </button>
        </form>
      )}
      {draft && (
        <div className="mt-6 border-t border-[#ECE4E7] pt-5">
          <ul className="space-y-1 text-sm text-[#766C72]">
            {Object.entries(draft.fuentes).map(([kind, dates]) => (
              <li key={kind}>
                {sourceLabels[kind]} ({dates.length}): {dates.length ? dates.join(', ') : 'Sin registros en el periodo'}.
              </li>
            ))}
          </ul>
          {draft.limitado && (
            <p className="mt-2 text-sm text-[#766C72]">
              Se limitó la cantidad de registros o la extensión del texto incluido.
            </p>
          )}
          <label htmlFor="summary-draft" className="mt-4 block text-sm font-semibold">Borrador editable</label>
          <textarea id="summary-draft" className={input} rows={9} maxLength={4000} value={draft.borrador}
            disabled={Boolean(busy)} onChange={(event) => setDraft({ ...draft, borrador: event.target.value })} />
          <button type="button" className="agenda-primary mt-4" onClick={approve}
            disabled={Boolean(busy) || !draft.borrador.trim()}>
            {busy === 'saving' ? 'Guardando…' : 'Aprobar y guardar'}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-[#A02C41]">{error}</p>}
      {saved && <p role="status" className="mt-4 text-sm text-[#617223]">Resumen guardado en Notas.</p>}
    </section>
  )
}
