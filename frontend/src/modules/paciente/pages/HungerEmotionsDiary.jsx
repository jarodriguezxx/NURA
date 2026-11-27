import { useEffect, useId, useRef, useState } from 'react'
import {
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconCheck,
  IconChevronLeft,
  IconHeart,
  IconLock,
} from '@tabler/icons-react'
import { useUnsavedChanges } from '../../../components/UnsavedChanges.jsx'
import { EMOCIONES, MOMENTOS, TIPOS_HAMBRE, localDateTimeKey } from '../diario/diarioModel.js'
import '../diario/diary.css'

const label = 'diary-label mb-2 block text-sm font-semibold'
const input = 'diary-input w-full rounded-[12px] px-4 py-3.5 text-sm'
const note = 'diary-muted mt-2 text-[13px] leading-relaxed'
const primary = 'diary-primary'
const ghost = 'diary-secondary'
const errorBanner = 'diary-error rounded-[12px] px-4 py-3 text-sm font-semibold'

const steps = [
  { title: 'Contexto y alimento', shortTitle: 'Contexto', subtitle: 'Cuéntanos un poquito sobre ese momento.' },
  { title: 'Antes y durante la comida', shortTitle: 'Durante', subtitle: 'Conectaste con tu cuerpo y reconociste cuán presente estuviste.' },
  { title: 'Después de comer', shortTitle: 'Después', subtitle: 'Date un momento para nombrar cómo te sentiste, sin juicios.' },
]

function Scale({ title, value, onChange, min, max, low, high, mid }) {
  const rangeId = useId()
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={rangeId} className={label}>{title}</label>
        <span className="diary-badge rounded-full px-3 py-1 text-sm font-bold">{value} / {max}</span>
      </div>
      <input id={rangeId} aria-describedby={rangeId + '-help'} aria-valuetext={`${value} de ${max}${value === min ? ' · ' + low : value === max ? ' · ' + high : ''}`} type="range" min={min} max={max} value={value}
        onChange={event => onChange(Number(event.target.value))} className="diary-range mt-2 w-full" />
      <div id={rangeId + '-help'} className="diary-muted mt-1 flex justify-between gap-4 text-xs">
        <span>{min} · {low}</span>
        {mid && <span className="text-center">{mid}</span>}
        <span className="text-right">{max} · {high}</span>
      </div>
    </div>
  )
}

function NumberChoices({ title, value, onChange, min, max, low, high }) {
  return <fieldset className="mt-7">
    <legend className={label}>{title}</legend>
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: max - min + 1 }, (_, index) => index + min).map(level => (
        <button key={level} type="button" onClick={() => onChange(level)} aria-pressed={value === level}
          className="diary-choice flex size-12 items-center justify-center rounded-2xl text-lg">
          {level}
        </button>
      ))}
    </div>
    <p className={note}>{min} · {low} &nbsp;—&nbsp; {max} · {high}</p>
  </fieldset>
}

function StepBadge({ index, active, done, title, shortTitle }) {
  return (
    <li
      aria-label={`Paso ${index + 1}: ${title}${done ? ', completado' : ''}`}
      aria-current={active ? 'step' : undefined}
      data-state={active ? 'active' : done ? 'done' : 'pending'}
      className="diary-step flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 rounded-[14px] border px-2 py-2 text-center text-xs transition sm:min-h-12 sm:flex-row sm:justify-start sm:gap-3 sm:px-3 sm:text-left sm:text-[13px]"
    >
      <span
        className="diary-step-icon flex size-6 shrink-0 items-center justify-center rounded-full sm:size-8"
        aria-hidden="true"
      >
        {done ? <IconCheck size={16} /> : index + 1}
      </span>
      <span aria-hidden="true">
        <small className="hidden text-xs font-semibold uppercase tracking-[0.11em] sm:block">Paso {index + 1}</small>
        <span className="sm:hidden">{shortTitle}</span>
        <span className="hidden sm:inline">{title}</span>
      </span>
    </li>
  )
}

function crearFormulario() {
  return {
    fecha: localDateTimeKey(new Date()),
    momento: '',
    lugar: '',
    comida: '',
    hambre: 3,
    tipoHambre: 'Fisiológica',
    emociones: [],
    otraEmocion: '',
    atencion: 3,
    satisfaccion: 5,
    pensamientos: '',
    culpa: 0,
  }
}

export default function HungerEmotionsDiary({ onBack, onSaved, onViewHistory, initialEntry }) {
  const { setDirty, requestLeave } = useUnsavedChanges()
  const baseline = useRef(null)
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(() => initialEntry ? { ...initialEntry, otraEmocion: initialEntry.otraEmocion || '' } : crearFormulario())
  if (baseline.current === null) baseline.current = JSON.stringify(form)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const solicitud = useRef(crypto.randomUUID())
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const dirty = !saved && JSON.stringify(form) !== baseline.current
  useEffect(() => {
    setDirty(dirty, saving)
    function beforeUnload(event) {
      if (dirty) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => { setDirty(false); window.removeEventListener('beforeunload', beforeUnload) }
  }, [dirty, saving, setDirty])
  useEffect(() => {
    document.getElementById(saved ? 'diary-done-title' : 'diary-step-title')?.focus()
  }, [step, saved])

  function change(key, value) {
    setForm(previous => ({ ...previous, [key]: value }))
  }

  function continuar() {
    if (!validate()) return
    setError('')
    setStep(previous => previous + 1)
  }

  function validate() {
    const date = new Date(form.fecha)
    let message = ''
    let field = 'diary-fecha'
    let page = 0
    if (!form.fecha || !Number.isFinite(date.getTime())) message = 'Escribe una fecha y hora válidas.'
    else if (date.getTime() > Date.now() + 60000) message = 'No puedes registrar un momento futuro.'
    else if (!MOMENTOS.includes(form.momento)) { message = 'Elige el momento del día.'; field = 'diary-momento' }
    else if (!form.comida.trim() || form.comida.trim().length > 5000) { message = 'Describe qué comiste, hasta 5000 caracteres.'; field = 'diary-comida' }
    else if (form.lugar.length > 255) { message = 'Usa hasta 255 caracteres para el lugar y la compañía.'; field = 'diary-lugar' }
    else if (step > 0 && form.emociones.includes('Otro') && !form.otraEmocion.trim()) { message = 'Describe la otra emoción.'; field = 'diary-otra'; page = 1 }
    else if (form.pensamientos.length > 5000) { message = 'Usa hasta 5000 caracteres para tus pensamientos.'; field = 'diary-pensamientos'; page = 2 }
    if (message) {
      setError(message); setStep(page)
      requestAnimationFrame(() => document.getElementById(field)?.focus())
      return false
    }
    setError(''); return true
  }

  async function guardar() {
    if (savingRef.current || !validate()) return
    savingRef.current = true; setSaving(true); setError('')
    try {
      await onSaved(form, solicitud.current)
      setDirty(false)
      setSaved(true)
    } catch (failure) { setError(failure.message || 'No se pudo guardar. Tu registro sigue aquí para volver a intentar.') }
    finally { savingRef.current = false; setSaving(false) }
  }

  function registrarOtro() {
    solicitud.current = crypto.randomUUID()
    const fresh = crearFormulario()
    baseline.current = JSON.stringify(fresh)
    setForm(fresh)
    setStep(0)
    setError('')
    setSaved(false)
  }


  if (saved) {
    return (
      <div className="diary mx-auto max-w-2xl space-y-6 pb-8">
        <section aria-labelledby="diary-done-title" className="diary-card rounded-[28px] p-8 text-center">
          <span className="diary-success-icon mx-auto flex size-14 items-center justify-center rounded-full" aria-hidden="true">
            <IconHeart size={28} />
          </span>
          <h2 id="diary-done-title" tabIndex={-1} className="diary-heading mt-5 text-2xl font-semibold">
            {form.id ? 'Registro actualizado' : 'Registro guardado'}
          </h2>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button type="button" className={primary} onClick={onViewHistory}>Ver mi historial <IconArrowRight size={18} aria-hidden /></button>
            <button type="button" className={ghost} onClick={registrarOtro}>Registrar otro momento</button>
          </div>

        </section>
        <button type="button" disabled={saving} onClick={() => requestLeave(onBack)} className="diary-link inline-flex items-center gap-2 text-sm font-semibold hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
        </button>
      </div>
    )
  }

  return (
    <div className="diary diary-registration mx-auto max-w-4xl space-y-4 pb-8 sm:space-y-6">
      <button type="button" disabled={saving} onClick={() => requestLeave(onBack)} className="diary-link inline-flex items-center gap-2 text-sm font-semibold hover:underline">
        <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
      </button>
      <p className="diary-notice flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed sm:items-center sm:text-sm">
        <IconLock size={16} className="mt-0.5 shrink-0 sm:mt-0" aria-hidden /> Tu nutrióloga puede consultar tus registros en el expediente.
      </p>

      <ol aria-label="Pasos del registro" className="diary-step-list grid grid-cols-3 gap-2 sm:gap-3">
        {steps.map(({ title, shortTitle }, index) => (
          <StepBadge key={title} index={index} title={title} shortTitle={shortTitle} active={index === step} done={index < step} />
        ))}
      </ol>

      <progress aria-label={`Paso ${step + 1} de 3 del registro diario`} value={step + 1} max="3"
        className="nura-step-progress h-2 w-full" />

      <section className="diary-card rounded-[28px] p-5 shadow-sm sm:p-7">
        <div className="mb-6 flex items-start gap-4">
          <span className="diary-success-icon flex size-10 shrink-0 items-center justify-center rounded-2xl font-semibold">
            0{step + 1}
          </span>
          <div>
            <h3 id="diary-step-title" tabIndex={-1} className="diary-heading text-xl font-semibold">{steps[step].title}</h3>
            <p className="diary-muted mt-1 text-sm">{steps[step].subtitle}</p>
          </div>
        </div>

        {step === 0 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="diary-fecha" className={label}>Fecha y hora</label>
              <div className="relative">
                <IconCalendar size={18} className="diary-muted pointer-events-none absolute left-4 top-4" aria-hidden />
                <input id="diary-fecha" type="datetime-local" max={localDateTimeKey(new Date())} value={form.fecha}
                  onChange={event => change('fecha', event.target.value)} className={input + ' pl-11'} />
              </div>
            </div>
            <div>
              <label htmlFor="diary-momento" className={label}>Momento del día / Tipo de toma</label>
              <select id="diary-momento" value={form.momento} onChange={event => { change('momento', event.target.value); setError('') }}
                aria-invalid={Boolean(error)} aria-describedby={error ? 'diary-error' : undefined} className={input}>
                <option value="" disabled>Selecciona una opción</option>
                {MOMENTOS.map(momento => <option key={momento}>{momento}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="diary-lugar" className={label}>Lugar y compañía</label>
              <input id="diary-lugar" maxLength={255} value={form.lugar} onChange={event => change('lugar', event.target.value)}
                placeholder="Ej. En casa, con mi familia, viendo televisión" className={input} />
              <p className={note}>¿Dónde estabas y con quién compartías este momento?</p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="diary-comida" className={label}>¿Qué comiste?</label>
              <textarea id="diary-comida" maxLength={5000} rows={4} value={form.comida} onChange={event => change('comida', event.target.value)}
                placeholder="Describe tus alimentos con tus propias palabras..." className={input} />
              <p className={note}>No necesitas indicar calorías, porciones exactas ni gramos.</p>
            </div>
          </div>
        )}

        {step === 1 && (
          <>
            <Scale title="¿Cuánta hambre sentiste?" value={form.hambre} onChange={value => change('hambre', value)}
              min={0} max={10} low="Nada de hambre" high="Mucha Hambre" />
            <fieldset className="mt-7">
              <legend className={label}>¿Qué tipo de hambre percibiste?</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {TIPOS_HAMBRE.map(tipo => (
                  <button type="button" key={tipo} onClick={() => change('tipoHambre', tipo)} aria-pressed={form.tipoHambre === tipo}
                    className="diary-choice rounded-2xl p-4 text-left text-sm"
                  >
                    {tipo}
                  </button>
                ))}
              </div>
              <p className={note}>Fisiológica: gradual · Emocional: repentina · Visual/social: estímulos o convivencia</p>
            </fieldset>
            <fieldset className="mt-7">
              <legend className={label}>¿Cómo te sentiste? Puedes elegir varias opciones.</legend>
              <div className="flex flex-wrap gap-2">
                {EMOCIONES.map(emocion => (
                  <button type="button" key={emocion} aria-pressed={form.emociones.includes(emocion)}
                    onClick={() => change('emociones', form.emociones.includes(emocion)
                      ? form.emociones.filter(item => item !== emocion)
                      : [...form.emociones, emocion])}
                    className="diary-choice rounded-full px-4 py-2 text-[13px] font-medium"
                  >
                    {emocion}
                  </button>
                ))}
              </div>
            </fieldset>
            {form.emociones.includes('Otro') && <div className="mt-5">
              <label htmlFor="diary-otra" className={label}>¿Qué otra emoción sentiste?</label>
              <input id="diary-otra" maxLength={255} value={form.otraEmocion} onChange={event => change('otraEmocion', event.target.value)} className={input} />
            </div>}
            <NumberChoices title="¿Qué tanta atención prestaste al comer?" value={form.atencion} onChange={value => change('atencion', value)}
              min={1} max={5} low="Con distracciones" high="Plenamente presente" />
          </>
        )}

        {step === 2 && (
          <>
            <Scale title="¿Qué tan satisfecha o llena te sentiste?" value={form.satisfaccion} onChange={value => change('satisfaccion', value)}
              min={0} max={10} low="Seguía con hambre" mid="5 · Satisfecha" high="Malestar físico" />
            <div className="mt-7">
              <label htmlFor="diary-pensamientos" className={label}>¿Qué pensamientos aparecieron después de comer?</label>
              <textarea id="diary-pensamientos" maxLength={5000} rows={4} value={form.pensamientos} onChange={event => change('pensamientos', event.target.value)}
                placeholder="Ej. Disfruté mi comida, comí rápido, me sentí tranquila..." className={input} />
              <p className={note}>Este espacio es libre de juicios. Escribe lo que necesites.</p>
            </div>
            <NumberChoices title="¿Experimentaste culpa después de comer?" value={form.culpa} onChange={value => change('culpa', value)}
              min={0} max={5} low="Sin culpa" high="Culpa intensa" />
          </>
        )}

        {error && <p id="diary-error" role="alert" className={errorBanner + ' mt-5'}>{error}</p>}

        <div className="diary-border mt-7 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
          {step > 0 ? (
            <button type="button" className={ghost} disabled={saving} onClick={() => { setStep(previous => previous - 1); setError('') }}>
              <IconChevronLeft size={18} aria-hidden /> Atrás
            </button>
          ) : <span aria-hidden="true" />}
          {step < 2 ? (
            <button type="button" className={primary} onClick={continuar}>Continuar <IconArrowRight size={18} aria-hidden /></button>
          ) : (
            <button type="button" className={primary} disabled={saving} aria-busy={saving} onClick={guardar}>
              <IconCheck size={18} aria-hidden /> {saving ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Guardar mi registro'}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
