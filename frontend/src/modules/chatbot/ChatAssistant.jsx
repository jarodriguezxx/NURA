
import { useEffect, useRef, useState } from 'react'
import { IconArrowRight, IconExternalLink, IconMinus, IconRefresh, IconSend, IconSparkles, IconUser } from '@tabler/icons-react'
import { askAssistant } from '../../services/chat.js'

const MAX_CARACTERES = 500

// Solo sugerimos lo que el backend ya sabe responder.
const MAX_INICIO = 4
const MAX_SEGUIDAS = 3

const SUGERENCIAS = {
  paciente: [
    '¿Cuándo es mi próxima cita?',
    '¿Qué cursos hay disponibles?',
    '¿Cómo agendo una cita?',
    '¿Quién es mi nutrióloga?',
    '¿Cuál es la última publicación de Facebook?',
    '¿Qué talleres hay disponibles?',
    '¿Dónde veo la comunidad?',
    '¿Qué especialistas están disponibles?',
    '¿Qué citas tengo mañana?',
    '¿Qué eventos hay disponibles?',
    '¿Dónde se realizará el taller?',
  ],
  profesional: [
    '¿Qué citas tengo mañana?',
    '¿Cuántos pacientes tengo asignados?',
    '¿Qué pacientes tengo en seguimiento?',
    '¿Qué pacientes tienen próximas citas?',
    '¿Dónde veo a mis pacientes?',
    '¿Qué talleres hay disponibles?',
    '¿Cuándo es mi próxima cita?',
    '¿Dónde veo los reportes del foro?',
    '¿Cuál es la última publicación de Facebook?',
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
    <span
      aria-hidden="true"
      className={'grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#b497ea] to-[#6a4aa3] text-white ' + clase}
    >
      <IconSparkles size={icono} stroke={1.6} />
    </span>
  )
}

// El backend marca lo importante con **negritas**.
// Se dibuja con elementos de React, nunca con innerHTML.
function Negritas({ texto }) {
  return texto.split('**').map((trozo, indice) => (
    indice % 2 === 1
      ? <strong key={indice} className="font-semibold">{trozo}</strong>
      : <span key={indice}>{trozo}</span>
  ))
}

function FormatoTexto({ texto }) {
  return texto.split('\n').filter(linea => linea.trim() !== '').map((linea, indice) => (
    linea.startsWith('• ')
      ? (
        <p key={indice} className="mt-1.5 flex gap-2">
          <span aria-hidden="true" className="text-lila-500">•</span>
          <span><Negritas texto={linea.slice(2)} /></span>
        </p>
      )
      : <p key={indice} className={indice ? 'mt-1.5' : ''}><Negritas texto={linea} /></p>
  ))
}

// Solo se abren enlaces https.
function enlaceHttps(url) {
  try {
    return new URL(url).protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

// Tarjeta de actividad o cita.
function TarjetaActividad({ tarjeta, destinos, onNavigate }) {
  const seccion = tarjeta.destino ? destinos?.[tarjeta.destino] : null
  const enlace = tarjeta.enlace ? enlaceHttps(tarjeta.enlace) : null

  const contenido = (
    <>
      <span className="flex items-start gap-3">
        {tarjeta.persona && (
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]"
          >
            <IconUser size={18} stroke={1.6} />
          </span>
        )}

        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold leading-snug text-ink">
            {tarjeta.titulo}
          </span>

          {tarjeta.detalle && (
            <span className="mt-0.5 block text-xs text-muted">
              {tarjeta.detalle}
            </span>
          )}
        </span>
      </span>

      {tarjeta.etiquetas?.length > 0 && (
        <span className="mt-2 flex flex-wrap gap-1">
          {tarjeta.etiquetas.map(etiqueta => (
            <span key={etiqueta} className="nura-chip !px-2 !py-0.5 !text-[11px]">
              {etiqueta}
            </span>
          ))}
        </span>
      )}
    </>
  )

  const base = 'block w-full rounded-xl border border-line bg-white/80 px-3 py-2.5 text-left dark:bg-white/5'

  const botonEnlace = enlace && (
    <a
      href={enlace}
      target="_blank"
      rel="noopener noreferrer"
      className="nura-btn nura-btn-soft mt-2 !min-h-8 !px-3 !text-xs"
    >
      {tarjeta.etiqueta_enlace || 'Abrir enlace'}
      <IconExternalLink size={14} aria-hidden="true" />
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  )

  if (!seccion || !onNavigate) {
    return <div className={base}>{contenido}{botonEnlace}</div>
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => onNavigate(seccion)}
        aria-label={`${tarjeta.titulo}. Abrir ${seccion}`}
        className={base + ' transition hover:-translate-y-0.5 hover:border-lila-300 hover:bg-lila-50 dark:hover:bg-[#3a2f4d]'}
      >
        {contenido}
      </button>
      {botonEnlace}
    </div>
  )
}

function MensajeAsistente({ mensaje, destinos, onNavigate, compacto }) {
  const tarjetas = mensaje.tarjetas || []

  // Un botón hacia una pestaña que este panel no tiene simplemente no se dibuja.
  const botones = (mensaje.botones || []).filter(
    boton => destinos?.[boton.destino] && onNavigate
  )

  return (
    <div className="flex items-end justify-start gap-2.5">
      <Avatar tamano="sm" />

      <div
        className={
          'min-w-0 max-w-[92%] rounded-2xl rounded-bl-md border bg-white/70 px-4 py-3 text-sm leading-relaxed text-ink dark:bg-white/10 '
          + (compacto ? '' : 'sm:max-w-[80%] ')
          + (mensaje.sinDatos ? 'border-dashed border-lila-300' : 'border-line')
        }
      >
        <span className="sr-only">Flor de higo: </span>

        <FormatoTexto texto={mensaje.texto} />

        {tarjetas.length > 0 && (
          <ul className={'mt-3 grid gap-2 ' + (compacto ? 'grid-cols-1' : 'sm:grid-cols-2')}>
            {tarjetas.map((tarjeta, indice) => (
              <li key={indice}>
                <TarjetaActividad
                  tarjeta={tarjeta}
                  destinos={destinos}
                  onNavigate={onNavigate}
                />
              </li>
            ))}
          </ul>
        )}

        {botones.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {botones.map(boton => (
              <button
                key={boton.destino + (boton.etiqueta || '')}
                type="button"
                onClick={() => onNavigate(destinos[boton.destino])}
                className="nura-btn nura-btn-soft !min-h-9 !px-4 !text-[13px]"
              >
                {boton.etiqueta || `Ir a ${destinos[boton.destino]}`}
                <IconArrowRight size={15} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function MensajePropio({ mensaje }) {
  return (
    <div className="flex items-end justify-end gap-2.5">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-gradient-to-br from-[#a083d6] to-[#6a4aa3] px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[75%]">
        <span className="sr-only">Tú: </span>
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

// `destinos` traduce el destino lógico del backend a una pestaña de este panel.
// `flotante` lo usa la burbuja del asistente.
export default function ChatAssistant({
  profile,
  token,
  messages,
  onMessages,
  destinos,
  onNavigate,
  flotante = false,
  onMinimizar,
}) {
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  const listaRef = useRef(null)
  const areaRef = useRef(null)
  const ultimaPregunta = useRef('')

  const esProfesional = profile.rol === 'Nutrióloga' || profile.rol === 'Psicóloga'

  const todasLasSugerencias = (
    esProfesional ? SUGERENCIAS.profesional : SUGERENCIAS.paciente
  ).filter(
    sugerencia => profile.rol !== 'Psicóloga' || !sugerencia.includes('pacientes')
  )

  // Se calcula a partir del historial.
  const yaPreguntadas = new Set(
    messages
      .filter(mensaje => mensaje.rol === 'usuario')
      .map(mensaje => mensaje.texto.trim().toLowerCase())
  )

  const pendientes = todasLasSugerencias.filter(
    sugerencia => !yaPreguntadas.has(sugerencia.toLowerCase())
  )

  const nombre = profile.nombre.split(' ')[0]

  // En la burbuja, al abrirse el cursor queda listo para escribir.
  useEffect(() => {
    if (flotante) areaRef.current?.focus()
  }, [flotante])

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

      onMessages(previous => [
        ...previous,
        {
          id: crypto.randomUUID(),
          rol: 'asistente',
          texto: respuesta.respuesta,
          sinDatos: !respuesta.encontrado,
          tarjetas: respuesta.tarjetas || [],
          botones: respuesta.botones || [],
        },
      ])
    } catch (failure) {
      setError(
        failure?.message || 'No pude responder en este momento. Inténtalo de nuevo.'
      )
    } finally {
      setCargando(false)
    }
  }

  function enviar(valor) {
    const pregunta = valor.trim()

    if (!pregunta || cargando) return

    setTexto('')

    onMessages(previous => [
      ...previous,
      {
        id: crypto.randomUUID(),
        rol: 'usuario',
        texto: pregunta,
      },
    ])

    pedirRespuesta(pregunta)
  }

  function nuevaConversacion() {
    onMessages([])
    setError('')
    setTexto('')
  }

  return (
    <section
      aria-label="Asistente Flor de higo"
      className={
        flotante
          ? 'flex h-full flex-col overflow-hidden'
          : 'nura-card flex h-[calc(100vh-17rem)] max-h-[720px] min-h-[480px] flex-col overflow-hidden !p-0'
      }
    >
      {/* Encabezado */}
      <header
        className={
          'flex items-center gap-3 border-b border-line '
          + (flotante ? 'px-4 py-3' : 'px-5 py-4')
        }
      >
        <Avatar tamano="md" />

        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-medium text-heading">
            Asistente Flor de higo
          </h2>
          <p className="truncate text-xs text-muted">
            Consulta tu información registrada en Flor de higo
          </p>
        </div>

        {!flotante && <span className="nura-chip">Versión inicial</span>}

        {messages.length > 0 && (
          <button
            type="button"
            onClick={nuevaConversacion}
            disabled={cargando}
            aria-label="Nueva conversación"
            title="Nueva conversación"
            className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-white/70 dark:hover:bg-white/10"
          >
            <IconRefresh size={20} stroke={1.5} aria-hidden="true" />
          </button>
        )}

        {flotante && onMinimizar && (
          <button
            type="button"
            onClick={onMinimizar}
            aria-label="Minimizar asistente"
            title="Minimizar"
            className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-white/70 dark:hover:bg-white/10"
          >
            <IconMinus size={20} stroke={1.5} aria-hidden="true" />
          </button>
        )}
      </header>

      {/* Historial */}
      <div
        ref={listaRef}
        tabIndex={0}
        className={'flex-1 overflow-y-auto ' + (flotante ? 'px-4 py-4' : 'px-5 py-5')}
      >
        <div
          role="log"
          aria-live="polite"
          aria-label="Conversación"
          className="space-y-4"
        >
          {messages.length === 0 && !cargando ? (
            <div className="mx-auto flex max-w-md flex-col items-center py-6 text-center">
              <Avatar tamano="lg" />

              <p className="mt-4 text-lg font-medium text-heading">
                Hola, {nombre}
              </p>

              <p className="mt-1 text-sm leading-relaxed text-muted">
                Pregúntame por tus citas, los cursos, talleres, eventos o especialistas
                de Flor de higo. Solo respondo con la información que está registrada
                en Flor de higo.
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {pendientes.slice(0, MAX_INICIO).map(sugerencia => (
                  <button
                    key={sugerencia}
                    type="button"
                    onClick={() => enviar(sugerencia)}
                    className={CLASE_SUGERENCIA}
                  >
                    {sugerencia}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map(mensaje => (
              mensaje.rol === 'usuario'
                ? <MensajePropio key={mensaje.id} mensaje={mensaje} />
                : (
                  <MensajeAsistente
                    key={mensaje.id}
                    mensaje={mensaje}
                    destinos={destinos}
                    onNavigate={onNavigate}
                    compacto={flotante}
                  />
                )
            ))
          )}

          {cargando && <Escribiendo />}

          {error && (
            <div
              role="alert"
              className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[#efcfd5] bg-rosa-50 px-4 py-3 text-center text-sm text-[#a02c41] dark:border-[#4a2f36] dark:bg-[#3c2a30] dark:text-[#f3b9c4]"
            >
              <p>{error}</p>

              <button
                type="button"
                onClick={() => pedirRespuesta(ultimaPregunta.current)}
                className="nura-btn nura-btn-soft !min-h-9"
              >
                Reintentar
              </button>
            </div>
          )}
        </div>

        {/* Sugerencias de seguimiento */}
        {messages.length > 0 && !cargando && !error && pendientes.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-xs text-muted">
              Podrías preguntar también:
            </p>

            <div className="flex flex-wrap gap-2">
              {pendientes.slice(0, MAX_SEGUIDAS).map(sugerencia => (
                <button
                  key={sugerencia}
                  type="button"
                  onClick={() => enviar(sugerencia)}
                  className={CLASE_SUGERENCIA}
                >
                  {sugerencia}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Campo de texto */}
      <form
        onSubmit={event => {
          event.preventDefault()
          enviar(texto)
        }}
        className="border-t border-line p-4"
      >
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="chat-pregunta" className="sr-only">
              Escribe tu pregunta
            </label>

            <textarea
              id="chat-pregunta"
              ref={areaRef}
              rows={1}
              maxLength={MAX_CARACTERES}
              value={texto}
              onChange={event => setTexto(event.target.value)}
              onKeyDown={event => {
                if (
                  event.key === 'Enter'
                  && !event.shiftKey
                  && !event.nativeEvent.isComposing
                ) {
                  event.preventDefault()
                  enviar(texto)
                }
              }}
              placeholder="Escribe tu pregunta…"
              className="nura-input max-h-32 resize-none outline-none focus:ring-4 focus:ring-lila-100 dark:focus:ring-[#3a2f4d]"
            />
          </div>

          <button
            type="submit"
            disabled={cargando || !texto.trim()}
            aria-label="Enviar pregunta"
            className="nura-btn size-12 shrink-0 !min-h-12 bg-lila-500 !p-0 text-white hover:bg-lila-700"
          >
            <IconSend size={20} stroke={1.6} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 flex justify-between gap-3 text-[11px] text-muted">
          <span>
            Enter envía · Shift + Enter agrega una línea. No escribas datos personales
            ni clínicos; no sustituyo a tu especialista.
          </span>

          {texto.length > 400 && (
            <span>{texto.length}/{MAX_CARACTERES}</span>
          )}
        </p>
      </form>
    </section>
  )
}
