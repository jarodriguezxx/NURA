import { useEffect, useId, useRef, useState } from 'react'
import {
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconCheck,
  IconChevronLeft,
  IconHeart,
  IconLeaf,
  IconLock,
  IconSparkles,
} from '@tabler/icons-react'
import { useUnsavedChanges } from '../../../components/UnsavedChanges.jsx'
import { EMOCIONES, MOMENTOS, TIPOS_HAMBRE, localDateTimeKey } from '../diario/diarioModel.js'

const label = 'mb-2 block text-sm font-semibold text-[#40373C]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-4 py-3.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E] focus:ring-4 focus:ring-[#EEE3EB]'
const note = 'mt-2 text-xs leading-relaxed text-[#827780]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-7 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const chipsOn = 'border-[#7A426E] bg-[#7A426E] text-white'
const chipsOff = 'border-[#E6DCE2] bg-[#FCFAFB] text-[#62545E] hover:border-[#7A426E]'
const errorBanner = 'rounded-[12px] bg-[#F9EDF1] px-4 py-3 text-sm font-semibold text-[#A02C41]'

const steps = [
  { title: 'Contexto y alimento', subtitle: 'Cuéntanos un poquito sobre este momento.' },
  { title: 'Antes y durante la comida', subtitle: 'Conecta con tu cuerpo y reconoce cuán presente estuviste.' },
  { title: 'Después de comer', subtitle: 'Date un momento para nombrar cómo te sientes, sin juicios.' },
]

function Scale({ title, value, onChange, min, max, low, high, mid }) {
  const rangeId = useId()
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={rangeId} className={label}>{title}</label>
        <span className="rounded-full bg-[#EEE7EC] px-3 py-1 text-sm font-bold text-[#581E4B]">{value} / {max}</span>
      </div>
      <input id={rangeId} aria-describedby={rangeId + '-help'} aria-valuetext={`${value} de ${max}${value === min ? ' · ' + low : value === max ? ' · ' + high : ''}`} type="range" min={min} max={max} value={value}
        onChange={event => onChange(Number(event.target.value))} className="mt-2 w-full accent-[#7A426E]" />
      <div id={rangeId + '-help'} className="mt-1 flex justify-between gap-4 text-[11px] text-[#827780]">
        <span>{min} · {low}</span>
        {mid && <span className="text-center">{mid}</span>}
        <span className="text-right">{max} · {high}</span>
      </div>
    </div>
  )
}

function StepBadge({ index, active, done, title }) {
  return (
    <div
      className={
        'flex min-h-12 items-center gap-3 rounded-[14px] border px-3 py-2 text-left text-[13px] transition ' +
        (active
          ? 'border-[#7A426E] bg-[#F5EDF3] font-semibold text-[#581E4B]'
          : done
            ? 'border-[#EAF0D8] bg-[#EAF0D8] text-[#617223]'
            : 'border-[#ECE4E7] bg-white text-[#827780]')
      }
      aria-current={active ? 'step' : undefined}
    >
      <span
        className={
          'flex size-8 shrink-0 items-center justify-center rounded-full ' +
          (active ? 'bg-[#7A426E] text-white' : done ? 'bg-[#617223] text-white' : 'border border-[#D6CDD3] text-[#827780]')
        }
        aria-hidden="true"
      >
        {done ? <IconCheck size={16} /> : index + 1}
      </span>
      <span>
        <small className="block text-[10px] font-semibold uppercase tracking-[0.11em] opacity-80">Paso {index + 1}</small>
        {title}
      </span>
    </div>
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
    visibilidad: 'privada',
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
      await onSaved({ ...form, visibilidad: 'privada' }, solicitud.current)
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

  const header = (
    <header className="rounded-[30px] bg-[#F1ECEF] p-6 sm:p-9">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]">
        <IconLeaf size={18} aria-hidden /> Mi espacio de bienestar
      </div>
      <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B] sm:text-4xl">Mi diario de alimentación y emociones</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
        Un espacio para observar cómo te sientes antes, durante y después de comer, sin juicios ni conteos de calorías.
      </p>
      <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-xs font-medium text-[#6B5B65]">
        <IconSparkles size={16} aria-hidden /> Tu espacio de bienestar
      </div>
    </header>
  )

  if (saved) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 pb-8">
        {header}
        <section aria-labelledby="diary-done-title" className="rounded-[28px] border border-[#ECE4E7] bg-white p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#EEF3E9] text-[#3E623A]" aria-hidden="true">
            <IconHeart size={28} />
          </span>
          <h2 id="diary-done-title" tabIndex={-1} className="mt-5 font-serif text-2xl font-semibold text-[#40373C]">
            {form.id ? 'Registro actualizado,' : 'Registro guardado,'} <em className="font-normal not-italic text-[#7A426E]">con cariño.</em>
          </h2>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button type="button" className={primary} onClick={onViewHistory}>Ver mi historial <IconArrowRight size={18} aria-hidden /></button>
            <button type="button" className={ghost} onClick={registrarOtro}>Registrar otro momento</button>
          </div>

        </section>
        <button type="button" disabled={saving} onClick={() => requestLeave(onBack)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
          <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <button type="button" disabled={saving} onClick={() => requestLeave(onBack)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
        <IconArrowLeft size={18} aria-hidden /> Volver a mi diario
      </button>
      {header}

      <div className="grid gap-3 sm:grid-cols-3">
        {steps.map(({ title }, index) => (
          <StepBadge key={title} index={index} title={title} active={index === step} done={index < step} />
        ))}
      </div>

      <progress aria-label={`Paso ${step + 1} de 3 del registro diario`} value={step + 1} max="3"
        className="h-2 w-full accent-[#581E4B]" />

      <section className={'rounded-[28px] border border-[#ECE4E7] bg-white p-5 shadow-sm sm:p-7'}>
        <div className="mb-6 flex items-start gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF0D8] font-semibold text-[#617223]">
            0{step + 1}
          </span>
          <div>
            <h3 id="diary-step-title" tabIndex={-1} className="font-serif text-xl font-semibold text-[#581E4B]">{steps[step].title}</h3>
            <p className="mt-1 text-sm text-[#827780]">{steps[step].subtitle}</p>
          </div>
        </div>

        {step === 0 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="diary-fecha" className={label}>Fecha y hora</label>
              <div className="relative">
                <IconCalendar size={18} className="pointer-events-none absolute left-4 top-4 text-[#827780]" aria-hidden />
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
            <Scale title="¿Cuánta hambre sientes?" value={form.hambre} onChange={value => change('hambre', value)}
              min={0} max={10} low="Nada de hambre" high="Hambre extrema" />
            <fieldset className="mt-7">
              <legend className={label}>¿Qué tipo de hambre percibes?</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {TIPOS_HAMBRE.map(tipo => (
                  <button type="button" key={tipo} onClick={() => change('tipoHambre', tipo)} aria-pressed={form.tipoHambre === tipo}
                    className={'rounded-2xl border p-4 text-left text-sm transition ' +
                      (form.tipoHambre === tipo
                        ? 'border-[#7A426E] bg-[#F5EDF3] font-semibold text-[#581E4B]'
                        : 'border-[#ECE4E7] text-[#62545E] hover:bg-[#FCFAFB]')}
                  >
                    {tipo}
                  </button>
                ))}
              </div>
              <p className={note}>Fisiológica: gradual · Emocional: repentina · Visual/social: estímulos o convivencia</p>
            </fieldset>
            <fieldset className="mt-7">
              <legend className={label}>¿Cómo te sientes? Puedes elegir varias opciones.</legend>
              <div className="flex flex-wrap gap-2">
                {EMOCIONES.map(emocion => (
                  <button type="button" key={emocion} aria-pressed={form.emociones.includes(emocion)}
                    onClick={() => change('emociones', form.emociones.includes(emocion)
                      ? form.emociones.filter(item => item !== emocion)
                      : [...form.emociones, emocion])}
                    className={'rounded-full border px-4 py-2 text-xs font-medium transition ' +
                      (form.emociones.includes(emocion) ? chipsOn : chipsOff)}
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
            <fieldset className="mt-7">
              <legend className={label}>¿Qué tanta atención prestaste al comer?</legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map(nivel => (
                  <button key={nivel} type="button" onClick={() => change('atencion', nivel)} aria-pressed={form.atencion === nivel}
                    className={'flex size-12 items-center justify-center rounded-2xl border text-lg ' +
                      (form.atencion === nivel
                        ? 'border-[#7A426E] bg-[#F5EDF3] text-[#581E4B]'
                        : 'border-[#E6DCE2] text-[#827780]')}
                  >
                    {nivel}
                  </button>
                ))}
              </div>
              <p className={note}>1 · Con distracciones &nbsp;—&nbsp; 5 · Plenamente presente</p>
            </fieldset>
          </>
        )}

        {step === 2 && (
          <>
            <Scale title="¿Qué tan satisfecha o llena te sientes?" value={form.satisfaccion} onChange={value => change('satisfaccion', value)}
              min={0} max={10} low="Sigo con hambre" mid="5 · Satisfecha" high="Malestar físico" />
            <div className="mt-7">
              <label htmlFor="diary-pensamientos" className={label}>¿Qué pensamientos aparecieron después de comer?</label>
              <textarea id="diary-pensamientos" maxLength={5000} rows={4} value={form.pensamientos} onChange={event => change('pensamientos', event.target.value)}
                placeholder="Ej. Disfruté mi comida, comí rápido, me sentí tranquila..." className={input} />
              <p className={note}>Este espacio es libre de juicios. Escribe lo que necesites.</p>
            </div>
            <Scale title="¿Experimentaste culpa después de comer?" value={form.culpa} onChange={value => change('culpa', value)}
              min={0} max={5} low="Sin culpa" high="Culpa intensa" />
            <p className="mt-7 flex items-center gap-2 text-sm text-[#62545E]"><IconLock size={18} aria-hidden /> {form.compartida ? 'Este registro está compartido con las especialistas que autorizaste.' : 'Este registro es privado y solo tú puedes consultarlo.'}</p>
          </>
        )}

        {error && <p id="diary-error" role="alert" className={errorBanner + ' mt-5'}>{error}</p>}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE4E7] pt-5">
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

      <div className="rounded-[24px] bg-[#EAF0D8] p-5">
        <div className="flex items-start gap-3">
          <IconHeart size={22} className="mt-0.5 shrink-0 text-[#617223]" aria-hidden />
          <p className="text-sm leading-6 text-[#526020]">
            Tu bienestar es un proceso, no una calificación. Este diario está pensado para acompañarte con amabilidad.
          </p>
        </div>
      </div>
    </div>
  )
}
