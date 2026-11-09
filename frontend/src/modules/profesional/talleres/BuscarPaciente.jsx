import { useMemo, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'

const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] pl-9 pr-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const menu = 'absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-[14px] border border-[#ECE4E7] bg-white py-1 shadow-[0_14px_34px_rgba(88,30,75,0.14)]'
const fila = 'flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-left'

// Matches ignoring accents and case so "Maria" finds "María".
function normalizar(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

// Type-ahead for enrolling: search by name, alias (pseudonym) or email and autofill
// the full address, so the specialist never has to remember it.
export default function BuscarPaciente({ id, pacientes, valor, elegido, onCambiar, onElegir, disabled = false }) {
  const [foco, setFoco] = useState(false)
  const [resaltado, setResaltado] = useState(-1)

  const texto = normalizar(valor).trim()
  const sugerencias = useMemo(() => {
    const base = (pacientes || []).filter(item => !elegido || item.id !== elegido.id)
    const filtrados = texto
      ? base.filter(item => normalizar(item.nombre).includes(texto)
        || normalizar(item.correo).includes(texto)
        || normalizar(item.pseudonimo).includes(texto))
      : base
    return filtrados.slice(0, 7)
  }, [pacientes, texto, elegido])

  const abierto = foco && !disabled && (sugerencias.length > 0 || (texto && !elegido))

  function elegir(paciente) {
    onElegir(paciente)
    setFoco(false)
    setResaltado(-1)
  }

  function teclas(event) {
    if (!abierto) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setResaltado(posicion => Math.min(posicion + 1, sugerencias.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setResaltado(posicion => Math.max(posicion - 1, 0))
    } else if (event.key === 'Escape') {
      setFoco(false)
      setResaltado(-1)
    } else if (event.key === 'Enter' && resaltado >= 0) {
      event.preventDefault()
      elegir(sugerencias[resaltado])
    }
  }

  return (
    <div className="relative">
      <span className="relative block">
        <IconSearch size={16} aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#766C72]" />
        <input
          id={id}
          role="combobox"
          aria-expanded={abierto}
          aria-controls={`${id}-sugerencias`}
          aria-autocomplete="list"
          type="text"
          inputMode="email"
          required
          autoComplete="off"
          disabled={disabled}
          value={valor}
          placeholder="Nombre, alias o correo…"
          onChange={event => {
            onCambiar(event.target.value)
            setResaltado(-1)
          }}
          onFocus={() => setFoco(true)}
          onBlur={() => setFoco(false)}
          onKeyDown={teclas}
          className={input}
        />
      </span>

      {abierto && (
        <ul id={`${id}-sugerencias`} role="listbox" aria-label="Pacientes disponibles" className={menu}>
          {sugerencias.map((paciente, posicion) => (
            <li
              key={paciente.id}
              id={`${id}-op-${paciente.id}`}
              role="option"
              aria-selected={resaltado === posicion}
              onMouseDown={event => { event.preventDefault(); elegir(paciente) }}
              onMouseEnter={() => setResaltado(posicion)}
              className={fila + (resaltado === posicion ? ' bg-[#F5EDF3]' : ' hover:bg-[#FCFAF2]')}
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-[#40373C]">
                  {paciente.nombre}
                  {paciente.pseudonimo && (
                    <span className="ml-2 font-normal text-[#617223]">@{paciente.pseudonimo}</span>
                  )}
                </span>
                <span className="block truncate text-[12px] text-[#766C72]">{paciente.correo}</span>
              </span>
              <span className="shrink-0 text-[11px] font-semibold text-[#581E4B]">Elegir</span>
            </li>
          ))}
          {!sugerencias.length && (
            <li className="px-3 py-2.5 text-[12px] text-[#766C72]">
              Ninguna paciente coincide con «{valor}». Revisa el correo o elige otra.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
