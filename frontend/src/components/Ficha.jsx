import { useLayoutEffect, useRef, useState } from 'react'
import {
  IconArrowDown,
  IconBook2,
  IconFileText,
  IconFlagCheck,
  IconHeartHandshake,
  IconListCheck,
  IconMessageCircle,
  IconNote,
  IconStars,
} from '@tabler/icons-react'
import RecursosApoyo from './RecursosApoyo.jsx'

// The nine fichas of a course, in the order the specialist writes them.
export const TIPOS_FICHA = [
  { tipo: 'Bienvenida', resumen: 'Saludo de apertura del curso.' },
  { tipo: 'Título', resumen: 'Encabezado para dividir el curso en temas.' },
  { tipo: 'Contenido', resumen: 'Texto para leer: conceptos y explicaciones.' },
  { tipo: 'Recurso', resumen: 'Archivos y enlaces de apoyo para consultar.' },
  { tipo: 'Nota', resumen: 'Aviso breve o recordatorio para la participante.' },
  { tipo: 'Actividad', resumen: 'Práctica con envío de evidencia (imagen o PDF).' },
  { tipo: 'Autoevaluación', resumen: 'Reflexión personal con envío de evidencia.' },
  { tipo: 'Chat', resumen: 'Conversación del curso sobre este tema.' },
  { tipo: 'Despedida', resumen: 'Cierre del curso y siguientes pasos.' },
]

// Only these two fichas take evidence uploads; the backend enforces the same rule.
export const TIPOS_EVIDENCIA = ['Actividad', 'Autoevaluación']
// These two greet every visitor, so their preview flag starts on.
export const PREVIA_POR_DEFECTO = ['Bienvenida', 'Título']

// Long paragraphs collapse on their own and offer an explicit "Leer más":
// reading a course should never mean facing a wall of text.
export function TextoLargo({ texto, className = '', claseBoton = 'text-[#7A426E]' }) {
  const ref = useRef(null)
  const [estado, setEstado] = useState('midiendo') // 'midiendo' | 'largo' | 'corto'
  const [abierto, setAbierto] = useState(false)

  // Layout effect measures before the paint: the first render already clips the text,
  // so a short paragraph never flashes a collapse that then disappears.
  useLayoutEffect(() => {
    const el = ref.current
    if (el) setEstado(el.scrollHeight > el.clientHeight + 4 ? 'largo' : 'corto')
  }, [texto])

  if (!texto) return null
  const recortado = estado !== 'corto' && !abierto
  return (
    <div className="relative">
      <p
        ref={ref}
        className={
          className +
          (recortado
            ? ' max-h-44 overflow-hidden [-webkit-mask-image:linear-gradient(#000_65%,transparent)] [mask-image:linear-gradient(#000_65%,transparent)]'
            : '')
        }
      >
        {texto}
      </p>
      {estado === 'largo' && (
        <button
          type="button"
          onClick={() => setAbierto(value => !value)}
          className={'mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold hover:underline ' + claseBoton}
          aria-expanded={abierto}
        >
          <IconArrowDown size={14} aria-hidden className={abierto ? 'rotate-180' : ''} />
          {abierto ? 'Mostrar menos' : 'Leer más'}
        </button>
      )}
    </div>
  )
}

// Every type dresses differently: its own colors, type scale and layout, so a course
// reads like a designed booklet instead of a stack of identical cards.
const ESTILOS = {
  Bienvenida: {
    Icono: IconHeartHandshake,
    clase: 'relative overflow-hidden rounded-[30px] border border-[#DCE7C4] bg-gradient-to-br from-[#F7FAEF] via-[#EEF4E0] to-[#E4EED2] p-7 sm:p-9',
    eyebrow: 'text-[#617223]',
    titulo: 'mt-2.5 max-w-[18ch] font-serif text-[30px] font-semibold leading-[1.12] text-[#3F4E17] sm:text-[38px]',
    cuerpo: 'mt-4 max-w-[62ch] text-[15.5px] leading-7 text-[#4F5B2E]',
    pill: 'bg-white/80 text-[#4C5C1B]',
    pillEnviada: 'bg-[#581E4B] text-white',
    claseBoton: 'text-[#4C5C1B]',
    // Faint watermark anchored to the card's bottom-right corner.
    marcaAgua: { Icono: IconHeartHandshake, clase: '-bottom-12 -right-8 text-[#617223]/10' },
  },
  Contenido: {
    Icono: IconBook2,
    clase: 'rounded-[26px] border border-[#ECE4E7] bg-white p-6 shadow-[0_18px_40px_-34px_rgba(64,55,60,.5)] sm:p-8',
    eyebrow: 'text-[#617223]',
    titulo: 'mt-2 font-serif text-[22px] font-semibold leading-snug text-[#40373C] sm:text-[26px]',
    // Serif body text gives the reading fichas an editorial voice of their own.
    cuerpo: 'mt-3.5 max-w-[68ch] font-serif text-[16.5px] leading-[1.75] text-[#544A51]',
    pill: 'bg-[#EAF0D8] text-[#617223]',
    pillEnviada: 'bg-[#F5EDF3] text-[#7A426E]',
    claseBoton: 'text-[#7A426E]',
  },
  Recurso: {
    Icono: IconFileText,
    clase: 'overflow-hidden rounded-[26px] border border-[#DCE7C4] bg-white',
    banda: 'flex items-center gap-3 bg-[#F0F5E3] px-6 py-4',
    titulo: 'min-w-0 font-serif text-[19px] font-semibold leading-snug text-[#3F4E17]',
    cuerpo: 'mt-3.5 text-sm leading-relaxed text-[#5C6B33]',
    pill: 'bg-white/85 text-[#4C5C1B]',
    pillEnviada: 'bg-[#581E4B] text-white',
    claseBoton: 'text-[#4C5C1B]',
    cuerpoClase: 'px-6 pb-6',
  },
  Nota: {
    Icono: IconNote,
    // Sticky-note feel: warm paper, a touch of tilt, no card chrome.
    clase: 'rotate-[-0.4deg] rounded-[10px] border-l-[6px] border-[#DFA93A] bg-[#FDF7E6] p-5 shadow-[0_18px_32px_-28px_rgba(90,70,20,.8)] sm:p-6',
    eyebrow: 'text-[#9A6B12]',
    titulo: 'mt-1.5 font-serif text-[19px] font-semibold italic leading-snug text-[#5B4A22] sm:text-[21px]',
    cuerpo: 'mt-2 max-w-[60ch] text-[14.5px] leading-relaxed text-[#7A6535]',
    pill: 'bg-[#F6E7C6] text-[#9A6B12]',
    pillEnviada: 'bg-[#581E4B] text-white',
    claseBoton: 'text-[#9A6B12]',
  },
  Actividad: {
    Icono: IconListCheck,
    clase: 'overflow-hidden rounded-[26px] border border-[#ECE4E7] bg-white',
    banda: 'flex items-center gap-3 border-l-[6px] border-[#617223] bg-[#F7F9F0] px-6 py-4',
    titulo: 'min-w-0 font-serif text-[19px] font-semibold leading-snug text-[#40373C]',
    cuerpo: 'mt-3.5 max-w-[64ch] text-sm leading-relaxed text-[#6F636B]',
    pill: 'bg-[#EAF0D8] text-[#617223]',
    pillEnviada: 'bg-[#581E4B] text-white',
    claseBoton: 'text-[#7A426E]',
    cuerpoClase: 'px-6 pb-6',
  },
  'Autoevaluación': {
    Icono: IconStars,
    clase: 'rounded-[26px] border-2 border-dashed border-[#D7C6E4] bg-gradient-to-br from-[#FCF9FD] to-[#F4EDF8] p-6 sm:p-8',
    eyebrow: 'text-[#7A426E]',
    titulo: 'mt-2 font-serif text-[22px] font-semibold leading-snug text-[#4B2E45] sm:text-[25px]',
    cuerpo: 'mt-3.5 max-w-[62ch] text-[15.5px] leading-7 text-[#63505E]',
    pill: 'bg-white/85 text-[#7A426E]',
    pillEnviada: 'bg-[#581E4B] text-white',
    claseBoton: 'text-[#7A426E]',
  },
  Chat: {
    Icono: IconMessageCircle,
    clase: 'overflow-hidden rounded-[26px] border border-[#E3D6E4] bg-[#FCFAFC]',
    banda: 'flex items-center gap-3 bg-[#7A426E] px-6 py-4 text-white',
    titulo: 'min-w-0 font-serif text-[19px] font-semibold leading-snug text-white',
    cuerpo: 'mt-3.5 text-sm leading-relaxed text-[#63505E]',
    pill: 'bg-white/15 text-white',
    pillEnviada: 'bg-white/15 text-white',
    claseBoton: 'text-[#7A426E]',
    cuerpoClase: 'px-6 pb-6',
  },
  Despedida: {
    Icono: IconFlagCheck,
    clase: 'rounded-[30px] bg-[#581E4B] p-7 text-center sm:p-9',
    eyebrow: 'text-[#D9C3D6]',
    titulo: 'mx-auto mt-3 max-w-[20ch] font-serif text-[28px] font-semibold leading-tight text-white sm:text-[34px]',
    cuerpo: 'mx-auto mt-3 max-w-[58ch] text-[15.5px] leading-7 text-[#EFE1EE]',
    pill: 'bg-white/15 text-white',
    pillEnviada: 'bg-white/15 text-white',
    claseBoton: 'text-[#EFE1EE]',
    centrado: true,
    marcaAgua: { Icono: IconFlagCheck, clase: '-bottom-14 -right-10 text-white/10' },
    // Small circular emblem that anchors the centered layout.
    emblema: { Icono: IconFlagCheck, clase: 'mx-auto mb-4 grid size-12 place-items-center rounded-full bg-white/15 text-white' },
  },
}

const eyebrowBase = 'flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.18em]'

function Pill({ clase, children }) {
  return <span className={'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] ' + clase}>{children}</span>
}

// One typed ficha of a course, shared by the patient's course view and the preview.
// Título and Nota get bespoke layouts; the rest share a shell driven by ESTILOS,
// so each type keeps its own colors, scale and header treatment.
// `children` carries what only some fichas show: the evidence UI of an Actividad or
// the conversation of a Chat ficha.
export default function Ficha({ token, ficha, children }) {
  const tipo = ficha.tipo || 'Actividad'
  const recursos = ficha.recursos || []
  const enviada = (ficha.mis_envios || []).length > 0
  const texto = ficha.instrucciones

  // A chapter divider: big serif heading between rules, never a card.
  if (tipo === 'Título') {
    return (
      <header className="pt-3">
        <div className="flex items-center gap-4">
          <span className="h-px flex-1 bg-[#DCE7C4]" aria-hidden />
          <span className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#617223]">Tema</span>
          <span className="h-px flex-1 bg-[#DCE7C4]" aria-hidden />
        </div>
        <h3 className="mx-auto mt-4 max-w-[24ch] text-center font-serif text-[28px] font-semibold leading-tight text-[#581E4B] sm:text-[34px]">
          {ficha.titulo}
        </h3>
        <TextoLargo key={texto} texto={texto}
          className="mx-auto mt-2.5 max-w-[54ch] text-center font-serif text-[15.5px] italic leading-relaxed text-[#766C72]"
          claseBoton="text-[#7A426E]" />
        <div className="max-w-3xl">
          <RecursosApoyo token={token} recursos={recursos} />
        </div>
        {children}
      </header>
    )
  }

  const estilos = ESTILOS[tipo] || ESTILOS.Contenido
  const { Icono } = estilos
  const etiqueta = (
    <span className={eyebrowBase + ' ' + estilos.eyebrow}>
      <Icono size={15} aria-hidden /> {tipo}
    </span>
  )
  const cuerpoInterno = (
    <>
      <TextoLargo key={texto} texto={texto} className={estilos.cuerpo} claseBoton={estilos.claseBoton} />
      {tipo === 'Chat' && !children && (
        <p className="mt-3 rounded-[14px] bg-white/80 px-4 py-3 text-[13px] leading-relaxed text-[#766C72]">
          La conversación del curso se activa al entrar: ahí escribirán la especialista y las participantes.
        </p>
      )}
      <RecursosApoyo token={token} recursos={recursos} sinTitulo={tipo === 'Recurso'} />
      {children}
    </>
  )

  return (
    <article className={estilos.clase}>
      {estilos.marcaAgua && (
        <estilos.marcaAgua.Icono size={220} stroke={1} aria-hidden
          className={'pointer-events-none absolute ' + estilos.marcaAgua.clase} />
      )}

      {estilos.banda ? (
        <>
          <div className={estilos.banda}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/70 text-[#617223]">
              <Icono size={18} aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <h3 className={estilos.titulo}>{ficha.titulo}</h3>
              <Pill clase={estilos.pill}>{tipo}</Pill>
            </div>
            {enviada && <Pill clase={estilos.pillEnviada}>Enviada</Pill>}
          </div>
          <div className={estilos.cuerpoClase || 'p-6'}>
            {cuerpoInterno}
          </div>
        </>
      ) : (
        <div className={estilos.centrado ? 'relative' : ''}>
          {estilos.emblema && (
            <span className={estilos.emblema.clase} aria-hidden>
              <estilos.emblema.Icono size={22} stroke={1.6} />
            </span>
          )}
          {/* Label row: the type on the left, the "Enviada" badge on the right. */}
          <div className={'flex flex-wrap items-center gap-3' + (estilos.centrado ? ' justify-center' : ' justify-between')}>
            {etiqueta}
            {!estilos.centrado && enviada && <Pill clase={estilos.pillEnviada}>Enviada</Pill>}
          </div>
          <h3 className={estilos.titulo}>{ficha.titulo}</h3>
          {cuerpoInterno}
        </div>
      )}
    </article>
  )
}
