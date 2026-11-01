import { useEffect, useId, useRef, useState } from 'react'
import { IconChevronDown, IconClock } from '@tabler/icons-react'
import { endTime } from './agendaModel.js'

const pad = value => String(value).padStart(2, '0')
const hours = Array.from({ length: 11 }, (_, index) => pad(index + 9))
const minutes = Array.from({ length: 60 }, (_, index) => pad(index))

function TimeWheel({ label, values, value, onChange }) {
  const list = useRef(null)
  const timer = useRef(null)
  const id = useId()
  const index = Math.max(0, values.indexOf(value))
  useEffect(() => { list.current.scrollTop = index * 44 }, [index])
  useEffect(() => () => clearTimeout(timer.current), [])
  function pick(next) { onChange(values[Math.max(0, Math.min(values.length - 1, next))]) }
  return <div className="agenda-wheel-column">
    <span id={id + '-label'}>{label}</span>
    <div className="agenda-wheel-list" ref={list} role="listbox" tabIndex={0} aria-labelledby={id + '-label'}
      aria-activedescendant={id + '-' + value}
      onScroll={() => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => pick(Math.round(list.current.scrollTop / 44)), 120)
      }}
      onKeyDown={event => {
        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: values.length - 1, PageDown: index + 5, PageUp: index - 5 }[event.key]
        if (next !== undefined) { event.preventDefault(); clearTimeout(timer.current); pick(next) }
      }}>
      {values.map((item, position) => <div key={item} id={id + '-' + item} role="option" aria-selected={item === value}
        className={item === value ? 'selected' : ''} onClick={() => { clearTimeout(timer.current); pick(position); list.current.focus() }}>{item}</div>)}
    </div>
  </div>
}

export default function TimePicker({ value, onChange, times, error }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('09:00')
  const root = useRef(null)
  const trigger = useRef(null)
  const id = useId()
  const valid = times.includes(draft)
  useEffect(() => {
    if (!open) return
    root.current.querySelector('[role="listbox"]')?.focus()
    function outside(event) { if (!root.current.contains(event.target)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function close() { setOpen(false); trigger.current?.focus() }
  return <div ref={root} className="agenda-wheel-picker" onKeyDown={event => {
    if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
  }}>
    <button ref={trigger} type="button" className="agenda-time-trigger" aria-expanded={open} aria-controls={id}
      aria-invalid={Boolean(error)} onClick={() => {
        if (open) close()
        else { setDraft(times.includes(value) ? value : times[0] || '09:00'); setOpen(true) }
      }}>
      <IconClock size={21} aria-hidden="true" /><span>{value || 'Elegir horario'}</span><IconChevronDown size={18} aria-hidden="true" />
    </button>
    {open && <section id={id} className="agenda-wheel-panel" aria-label="Seleccionar horario">
      <h3>Elige tu horario</h3>
      <p>Desliza para elegir horas y minutos.</p>
      <div className="agenda-wheel-pair">
        <div className="agenda-wheel-highlight" aria-hidden="true" />
        <TimeWheel label="Hora" values={hours} value={draft.slice(0, 2)} onChange={hour => setDraft(current => `${hour}:${current.slice(3)}`)} />
        <span className="agenda-wheel-colon" aria-hidden="true">:</span>
        <TimeWheel label="Minutos" values={minutes} value={draft.slice(3)} onChange={minute => setDraft(current => `${current.slice(0, 2)}:${minute}`)} />
      </div>
      <p role="status" className={valid ? 'agenda-wheel-summary' : 'agenda-field-error'}>
        {valid ? `Consulta de ${draft} a ${endTime(draft)} · 50 minutos` : 'Esta hora no está disponible. Elige otra combinación.'}
      </p>
      <div className="agenda-wheel-actions">
        <button type="button" className="agenda-outline" onClick={close}>Cancelar</button>
        <button type="button" className="agenda-primary" disabled={!valid} onClick={() => { if (times.includes(draft)) { onChange(draft); close() } }}>Confirmar</button>
      </div>
    </section>}
    {!open && value && <p className="agenda-field-hint" role="status">Tu consulta: {value} – {endTime(value)}</p>}
  </div>
}
