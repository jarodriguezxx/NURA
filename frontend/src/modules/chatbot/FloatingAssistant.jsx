import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconSparkles } from '@tabler/icons-react'
import ChatAssistant from './ChatAssistant.jsx'
import { EVENTO_ABRIR_ASISTENTE } from './abrirAsistente.js'

// Asistente: acceso en cabecera móvil y burbuja movible en escritorio.
//  - Se mantiene en pantalla en todas las pestañas: se dibuja al nivel del panel, no dentro de una pestaña.
//  - Se arrastra con el dedo o el mouse (y con las flechas del teclado cuando tiene el foco).
//  - Al tocarla se abre el chat justo donde está la burbuja; «Minimizar» (o Esc) la devuelve a su lugar.

const BURBUJA = 60            // tamaño de la burbuja en píxeles
const MARGEN = 12             // separación mínima con el borde de la ventana
const UMBRAL_ARRASTRE = 6     // píxeles que hay que mover para que cuente como arrastre y no como toque
const PASO_TECLADO = 24
const ANCHO_PANEL = 400
const ALTO_PANEL = 600
const CLAVE_POSICION = 'nura.asistente.posicion'

const limitar = (valor, minimo, maximo) => Math.min(Math.max(valor, minimo), Math.max(minimo, maximo))

// La posición guardada es solo una comodidad de cada navegador: si no se puede leer o escribir, no pasa nada.
function posicionGuardada() {
  try {
    const guardada = JSON.parse(window.localStorage.getItem(CLAVE_POSICION))
    if (guardada && Number.isFinite(guardada.x) && Number.isFinite(guardada.y)) return guardada
  } catch { /* sin almacenamiento disponible */ }
  return null
}

function guardarPosicion(posicion) {
  try { window.localStorage.setItem(CLAVE_POSICION, JSON.stringify(posicion)) } catch { /* se ignora */ }
}

// Mantiene la burbuja completa dentro de la ventana.
function dentroDeLaVentana(posicion) {
  return {
    x: limitar(posicion.x, MARGEN, window.innerWidth - BURBUJA - MARGEN),
    y: limitar(posicion.y, MARGEN, window.innerHeight - BURBUJA - MARGEN),
  }
}

function posicionInicial() {
  return dentroDeLaVentana(posicionGuardada() ?? { x: window.innerWidth - BURBUJA - 24, y: window.innerHeight - BURBUJA - 24 })
}

// Dónde queda el panel abierto: crece desde la burbuja hacia el centro de la pantalla, sin salirse.
function geometriaPanel(burbuja) {
  const ancho = window.innerWidth
  const alto = window.innerHeight
  const movil = ancho < 768
  const anchoPanel = movil ? ancho - 2 * MARGEN : Math.min(ANCHO_PANEL, ancho - 2 * MARGEN)
  const altoPanel = Math.min(ALTO_PANEL, alto - 2 * MARGEN)
  const haciaIzquierda = burbuja.x + BURBUJA / 2 > ancho / 2
  const haciaArriba = burbuja.y + BURBUJA / 2 > alto / 2
  const izquierda = movil ? MARGEN : limitar(haciaIzquierda ? burbuja.x + BURBUJA - anchoPanel : burbuja.x, MARGEN, ancho - anchoPanel - MARGEN)
  const arriba = limitar(haciaArriba ? burbuja.y + BURBUJA - altoPanel : burbuja.y, MARGEN, alto - altoPanel - MARGEN)
  return {
    left: izquierda, top: arriba, width: anchoPanel, height: altoPanel,
    origen: `${haciaIzquierda ? 'right' : 'left'} ${haciaArriba ? 'bottom' : 'top'}`,
  }
}

export default function FloatingAssistant({ profile, token, messages, onMessages, destinos, onNavigate }) {
  const [abierto, setAbierto] = useState(false)
  const [movil, setMovil] = useState(() => window.innerWidth < 768)
  const [visible, setVisible] = useState(false)       // para animar el crecimiento del panel
  const [arrastrando, setArrastrando] = useState(false)
  const [posicion, setPosicion] = useState(posicionInicial)
  const [, setVentana] = useState(0)                  // fuerza recalcular el panel al cambiar el tamaño de la ventana
  const botonRef = useRef(null)
  const posicionRef = useRef(posicion)
  const gesto = useRef(null)                          // { id, inicioX, inicioY, origenX, origenY, movido }
  const acabaDeArrastrar = useRef(false)
  const primeraVez = useRef(true)

  function fijarPosicion(nueva) {
    posicionRef.current = nueva
    setPosicion(nueva)
  }

  // Si la ventana se hace más chica, la burbuja no puede quedar fuera de la pantalla.
  useEffect(() => {
    function alCambiarTamano() {
      setMovil(window.innerWidth < 768)
      fijarPosicion(dentroDeLaVentana(posicionRef.current))
      setVentana(valor => valor + 1)
    }
    window.addEventListener('resize', alCambiarTamano)
    return () => window.removeEventListener('resize', alCambiarTamano)
  }, [])

  // Otras partes de la pantalla (la tarjeta de Inicio) pueden pedir que se abra el chat.
  useEffect(() => {
    const abrir = () => setAbierto(true)
    window.addEventListener(EVENTO_ABRIR_ASISTENTE, abrir)
    return () => window.removeEventListener(EVENTO_ABRIR_ASISTENTE, abrir)
  }, [])

  // Animación de crecimiento: el panel entra pequeño y pasa a su tamaño en el siguiente cuadro.
  useEffect(() => {
    if (!abierto) return undefined
    const cuadro = window.requestAnimationFrame(() => setVisible(true))
    return () => { window.cancelAnimationFrame(cuadro); setVisible(false) }
  }, [abierto])

  // Al minimizar, el foco vuelve a la burbuja (no al iniciar la página).
  useEffect(() => {
    if (primeraVez.current) { primeraVez.current = false; return }
    if (!abierto) {
      const boton = window.innerWidth < 768 ? document.getElementById('dashboard-mobile-assistant') : botonRef.current
      boton?.focus({ preventScroll: true })
    }
  }, [abierto])

  function alPresionar(evento) {
    if (evento.pointerType === 'mouse' && evento.button !== 0) return
    evento.currentTarget.setPointerCapture?.(evento.pointerId)
    gesto.current = {
      id: evento.pointerId, inicioX: evento.clientX, inicioY: evento.clientY,
      origenX: posicionRef.current.x, origenY: posicionRef.current.y, movido: false,
    }
  }

  function alMover(evento) {
    const actual = gesto.current
    if (!actual || actual.id !== evento.pointerId) return
    const dx = evento.clientX - actual.inicioX
    const dy = evento.clientY - actual.inicioY
    if (!actual.movido && Math.hypot(dx, dy) < UMBRAL_ARRASTRE) return
    actual.movido = true
    setArrastrando(true)
    fijarPosicion(dentroDeLaVentana({ x: actual.origenX + dx, y: actual.origenY + dy }))
  }

  function terminarGesto(evento) {
    const actual = gesto.current
    if (!actual || actual.id !== evento.pointerId) return
    evento.currentTarget.releasePointerCapture?.(evento.pointerId)
    gesto.current = null
    setArrastrando(false)
    if (actual.movido) {
      acabaDeArrastrar.current = true   // el «click» que sigue al soltar no debe abrir el chat
      guardarPosicion(posicionRef.current)
    }
  }

  function alHacerClick() {
    if (acabaDeArrastrar.current) { acabaDeArrastrar.current = false; return }
    setAbierto(true)
  }

  // Alternativa al arrastre para quien no usa mouse ni pantalla táctil.
  function alPresionarTecla(evento) {
    const pasos = { ArrowLeft: [-PASO_TECLADO, 0], ArrowRight: [PASO_TECLADO, 0], ArrowUp: [0, -PASO_TECLADO], ArrowDown: [0, PASO_TECLADO] }
    const paso = pasos[evento.key]
    if (!paso) return
    evento.preventDefault()
    const nueva = dentroDeLaVentana({ x: posicionRef.current.x + paso[0], y: posicionRef.current.y + paso[1] })
    fijarPosicion(nueva)
    guardarPosicion(nueva)
  }

  function minimizar() { setAbierto(false) }

  // Al ir a otra pestaña desde el chat, el panel se minimiza para que se vea la pantalla de destino.
  function irA(seccion) {
    onNavigate?.(seccion)
    setAbierto(false)
  }

  const panel = abierto ? geometriaPanel(posicion) : null

  return createPortal(
    <>
      {!abierto && !movil && (
        <button ref={botonRef} type="button" onClick={alHacerClick} onKeyDown={alPresionarTecla}
          onPointerDown={alPresionar} onPointerMove={alMover} onPointerUp={terminarGesto} onPointerCancel={terminarGesto}
          aria-label="Abrir el Asistente Flor de higo" aria-describedby="asistente-ayuda-mover"
          title="Asistente Flor de higo · arrástrame para moverme"
          style={{ left: posicion.x, top: posicion.y, width: BURBUJA, height: BURBUJA, touchAction: 'none' }}
          className={'fixed z-50 grid select-none place-items-center rounded-full bg-gradient-to-br from-[#b497ea] to-[#6a4aa3] text-white shadow-xl shadow-[#6a4aa3]/30 outline-none '
            + 'focus-visible:ring-4 focus-visible:ring-lila-300 motion-safe:transition-transform '
            + (arrastrando ? 'scale-110 cursor-grabbing' : 'cursor-grab hover:scale-105')}>
          <IconSparkles size={28} stroke={1.6} aria-hidden="true" />
        </button>
      )}
      {!movil && <span id="asistente-ayuda-mover" className="sr-only">
        Puedes mover la burbuja con las flechas del teclado o arrastrándola.
      </span>}

      {abierto && (
        <div role="dialog" aria-label="Asistente Flor de higo"
          onKeyDown={evento => { if (evento.key === 'Escape') minimizar() }}
          style={{ left: panel.left, top: panel.top, width: panel.width, height: panel.height, transformOrigin: panel.origen }}
          className={'nura-card fixed z-50 overflow-hidden !bg-white !p-0 shadow-2xl motion-safe:transition-[transform,opacity] motion-safe:duration-200 dark:!bg-[#241d33] '
            + (visible ? 'scale-100 opacity-100' : 'scale-75 opacity-0')}>
          <ChatAssistant profile={profile} token={token} messages={messages} onMessages={onMessages}
            destinos={destinos} onNavigate={irA} flotante onMinimizar={minimizar} />
        </div>
      )}
    </>,
    document.body,
  )
}
