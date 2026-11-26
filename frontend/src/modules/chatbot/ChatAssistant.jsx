import { useEffect, useRef, useState } from 'react'
import { IconRefresh, IconSend, IconSparkles } from '@tabler/icons-react'
import { askAssistant } from '../../services/chat.js'

const MAX_CARACTERES = 500

// Solo sugerimos lo que el backend ya sabe responder; se amplía con cada intención nueva.
// Al empezar se muestran las primeras MAX_INICIO; después de cada respuesta, las siguientes
// MAX_SEGUIDAS que todavía no se hayan preguntado.
const MAX_INICIO = 4
const MAX_SEGUIDAS = 3
const SUGERENCIAS = {
  paciente: [
    '¿Cuándo es mi próxima cita?',
    '¿Qué cursos hay disponibles?',
    '¿Quién es mi nutrióloga?',
    '¿Qué talleres hay disponibles?',
    '¿Qué especialistas están disponibles?',
    '¿Qué citas tengo mañana?',
    '¿Qué eventos hay disponibles?',
    '¿Dónde se realizará el taller?',
  ],
  profesional: [
    '¿Qué citas tengo mañana?',
    '¿Cuántos pacientes tengo asignados?',
    '¿Qué pacientes tengo en seguimiento?',
    '¿Qué talleres hay disponibles?',
    '¿Cuándo es mi próxima cita?',
    '¿Qué especialistas están disponibles?',
    '¿Qué cursos hay disponibles?',
    '¿Dónde se realizará el taller?',
  ],
}
const CLASE_SUGERENCIA = 'rounded-full border border-line bg-white/60 px-4 py-2 text-[13px] text-ink transition-colors hover:bg-lila-100 dark:bg-white/5 dark:hover:bg-[#3a2f4d]'

const TAMANOS_AVATAR = { sm: ['size-8', 16], md: ['size-10', 20], lg: ['size-14', 28] }

function Avatar({ tamano = 'md' }) {
  const [clase, icono] = TAMANOS_AVATAR[tamano]
  return (
    <span aria-hidden="true" className={'grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#b497ea] to-[#6a4aa3] text-white ' + clase}>
      <IconSparkles size={icono} stroke={1.6} />
    </span>
  )
}

function Burbuja({ mensaje }) {
  const propia = mensaje.rol === 'usuario'
  const base = 'max-w-[85%] whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] '
  const estilo = propia
    ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-[#a083d6] to-[#6a4aa3] text-white'
    : 'rounded-2xl rounded-bl-md border bg-white/70 text-ink dark:bg-white/10 ' + (mensaje.sinDatos ? 'border-dashed border-lila-300' : 'border-line')
  return (
    <div className={'flex items-end gap-2.5 ' + (propia ? 'justify-end' : 'justify-start')}>
      {!propia && <Avatar tamano="sm" />}
      <p className={base + estilo}>
        <span className="sr-only">{propia ? 'Tú: ' : 'Flor de higo: '}</span>
        {mensaje.texto}
      </p>
    </div>
  )
}

function Escribiendo() {
  return (
    <div className="flex items-end gap-2.5" role="status">
      <Avatar tamano="sm" />
      <div className="flex gap-1.5 rounded-2xl rounded-bl-md border border-line bg-white/70 px-4 py-4 dark:bg-white/10">
        <span className="size-2 animate-bounce rounded-full bg-lila-300" />
        <span className="size-2 animate-bounce rounded-full bg-lila-300 [animation-delay:150ms]" />
        <span className="size-2 animate-bounce rounded-full bg-lila-300 [animation-delay:300ms]" />
      </div>
      <span className="sr-only">Flor de higo está escribiendo</span>
    </div>
  )
}

export default function ChatAssistant({ profile, token, messages, onMessages }) {
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const listaRef = useRef(null)
  const ultimaPregunta = useRef('')

  const esProfesional = profile.rol === 'Nutrióloga' || profile.rol === 'Psicóloga'
  const todasLasSugerencias = (esProfesional ? SUGERENCIAS.profesional : SUGERENCIAS.paciente)
    .filter(sugerencia => profile.rol !== 'Psicóloga' || !sugerencia.includes('pacientes'))
  // Se calcula a partir del historial: así sobrevive al cambio de pestaña y «Nueva conversación» las devuelve todas.
  const yaPreguntadas = new Set(messages.filter(mensaje => mensaje.rol === 'usuario').map(mensaje => mensaje.texto.trim().toLowerCase()))
  const pendientes = todasLasSugerencias.filter(sugerencia => !yaPreguntadas.has(sugerencia.toLowerCase()))
  const nombre = profile.nombre.split(' ')[0]

  useEffect(() => {
    const lista = listaRef.current
    if (lista) lista.scrollTop = lista.scrollHeight
  }, [messages, cargando, error])

  async function pedirRespuesta(pregunta) {
    ultimaPregunta.current = pregunta
    setError('')
    setCargando(true)
    try {
      const respuesta = await askAssistant(token, pregunta)
      onMessages(previous => [...previous, {
        id: crypto.randomUUID(), rol: 'asistente', texto: respuesta.respuesta, sinDatos: !respuesta.encontrado,
      }])
    } catch (failure) {
      setError(failure?.message || 'No pude responder en este momento. Inténtalo de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  function enviar(valor) {
    const pregunta = valor.trim()
    if (!pregunta || cargando) return
    setTexto('')
    onMessages(previous => [...previous, { id: crypto.randomUUID(), rol: 'usuario', texto: pregunta }])
    pedirRespuesta(pregunta)
  }

  function nuevaConversacion() {
    onMessages([])
    setError('')
    setTexto('')
  }

  return (
    <section aria-label="Asistente Flor de higo" className="nura-card flex h-[calc(100vh-17rem)] max-h-[720px] min-h-[480px] flex-col overflow-hidden !p-0">
      {/* Encabezado */}
      <header className="flex items-center gap-3 border-b border-line px-5 py-4">
        <Avatar tamano="md" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-medium text-heading">Asistente Flor de higo</h2>
          <p className="truncate text-xs text-muted">Consulta tu información registrada en Flor de higo</p>
        </div>
        <span className="nura-chip">Versión inicial</span>
        {messages.length > 0 && (
          <button type="button" onClick={nuevaConversacion} disabled={cargando} aria-label="Nueva conversación" title="Nueva conversación"
            className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-white/70 dark:hover:bg-white/10">
            <IconRefresh size={20} stroke={1.5} aria-hidden="true" />
          </button>
        )}
      </header>

      {/* Historial */}
      <div ref={listaRef} tabIndex={0} className="flex-1 overflow-y-auto px-5 py-5">
        <div role="log" aria-live="polite" aria-label="Conversación" className="space-y-4">
        {messages.length === 0 && !cargando ? (
          <div className="mx-auto flex max-w-md flex-col items-center py-6 text-center">
            <Avatar tamano="lg" />
            <p className="mt-4 text-lg font-medium text-heading">Hola, {nombre}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Pregúntame por tus citas, los cursos, talleres, eventos o especialistas de Flor de higo. Solo respondo con la información que está registrada en Flor de higo.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {pendientes.slice(0, MAX_INICIO).map(sugerencia => (
                <button key={sugerencia} type="button" onClick={() => enviar(sugerencia)} className={CLASE_SUGERENCIA}>
                  {sugerencia}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map(mensaje => <Burbuja key={mensaje.id} mensaje={mensaje} />)
        )}

        {cargando && <Escribiendo />}

        {error && (
          <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[#efcfd5] bg-rosa-50 px-4 py-3 text-center text-sm text-[#a02c41] dark:border-[#4a2f36] dark:bg-[#3c2a30] dark:text-[#f3b9c4]">
            <p>{error}</p>
            <button type="button" onClick={() => pedirRespuesta(ultimaPregunta.current)} className="nura-btn nura-btn-soft !min-h-9">
              Reintentar
            </button>
          </div>
        )}
        </div>

        {/* Sugerencias de seguimiento: aparecen debajo de la última respuesta */}
        {messages.length > 0 && !cargando && !error && pendientes.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-xs text-muted">Podrías preguntar también:</p>
            <div className="flex flex-wrap gap-2">
              {pendientes.slice(0, MAX_SEGUIDAS).map(sugerencia => (
                <button key={sugerencia} type="button" onClick={() => enviar(sugerencia)} className={CLASE_SUGERENCIA}>
                  {sugerencia}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Campo de texto */}
      <form onSubmit={event => { event.preventDefault(); enviar(texto) }} className="border-t border-line p-4">
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="chat-pregunta" className="sr-only">Escribe tu pregunta</label>
            <textarea id="chat-pregunta" rows={1} maxLength={MAX_CARACTERES} value={texto}
              onChange={event => setTexto(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  enviar(texto)
                }
              }}
              placeholder="Escribe tu pregunta…"
              className="nura-input max-h-32 resize-none outline-none focus:ring-4 focus:ring-lila-100 dark:focus:ring-[#3a2f4d]" />
          </div>
          <button type="submit" disabled={cargando || !texto.trim()} aria-label="Enviar pregunta"
            className="nura-btn size-12 shrink-0 !min-h-12 bg-lila-500 !p-0 text-white hover:bg-lila-700">
            <IconSend size={20} stroke={1.6} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 flex justify-between gap-3 text-[11px] text-muted">
          <span>Enter envía · Shift + Enter agrega una línea. No escribas datos personales ni clínicos; no sustituyo a tu especialista.</span>
          {texto.length > 400 && <span>{texto.length}/{MAX_CARACTERES}</span>}
        </p>
      </form>
    </section>
  )
}