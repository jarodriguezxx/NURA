import { IconClock } from '@tabler/icons-react'

// Selección por instante, no por texto HH:mm: dos instantes pueden tener la misma hora local de la persona usuaria.
export default function TimePicker({ value, onChange, slots, error }) {
  return <div className="agenda-wheel-picker">
    <div className="agenda-time-options" role="radiogroup" aria-label="Horarios disponibles" aria-invalid={Boolean(error)}>
      {slots.map(slot => <label key={slot.inicio_utc} className={value === slot.inicio_utc ? 'selected' : ''}>
        <input type="radio" name="agenda-inicio" value={slot.inicio_utc} checked={value === slot.inicio_utc} onChange={() => onChange(slot.inicio_utc)} />
        <IconClock size={17} aria-hidden="true" />
        {slot.inicio_local.slice(11, 16)} – {slot.fin_local.slice(11, 16)} ({slot.inicio_local.slice(19)}) · {slot.duracion_minutos} min
      </label>)}
    </div>
  </div>
}
