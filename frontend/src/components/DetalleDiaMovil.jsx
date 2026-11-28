import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconCalendarEvent, IconChevronUp, IconX } from '@tabler/icons-react'
import './detalleDiaMovil.css'

const query = '(max-width: 767px)'

export function usePanelDia() {
  const [mobile, setMobile] = useState(() => window.matchMedia(query).matches)
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => {
      setMobile(media.matches)
      if (!media.matches) setOpen(false)
    }
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const show = useCallback(element => {
    if (!window.matchMedia(query).matches) return
    trigger.current = element || document.activeElement
    setOpen(true)
  }, [])
  const hide = useCallback(() => setOpen(false), [])
  return { mobile, open, trigger, show, hide }
}

export default function DetalleDiaMovil({ panel, title, children, className = '', contextClassName = '' }) {
  const dialog = useRef(null)
  const heading = useRef(null)
  const titleId = useId()
  const displayTitle = title.charAt(0).toUpperCase() + title.slice(1)
  const { mobile, open, hide, show, trigger } = panel

  useEffect(() => {
    if (!mobile || !open) return
    const element = dialog.current
    const body = document.body
    const x = window.scrollX, y = window.scrollY
    const properties = ['position', 'top', 'left', 'right', 'width', 'overflow']
    const saved = Object.fromEntries(properties.map(key => [key, body.style[key]]))
    Object.assign(body.style, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' })
    element.showModal()
    heading.current?.focus({ preventScroll: true })
    return () => {
      if (element.open) element.close()
      Object.assign(body.style, saved)
      window.scrollTo({ left: x, top: y, behavior: 'instant' })
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
    }
  }, [mobile, open, trigger])

  if (!mobile) return children
  return <>
    <div className={className}>
      <button type="button" className="day-sheet-trigger" aria-haspopup="dialog" aria-expanded={open}
        onClick={event => show(event.currentTarget)}>
        <IconCalendarEvent size={23} aria-hidden="true" />
        <span><strong>{displayTitle}</strong><small>Ver citas, actividades y pendientes</small></span>
        <IconChevronUp size={20} aria-hidden="true" />
      </button>
    </div>
    {open && createPortal(<dialog ref={dialog} className={`day-sheet ${contextClassName}`} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); hide() }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
          .filter(element => element.getClientRects().length && element.tabIndex >= 0)
        if (!controls.length) { event.preventDefault(); return }
        const first = controls[0], last = controls.at(-1)
        if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) {
          event.preventDefault(); last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus()
        }
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return
        const box = event.currentTarget.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) hide()
      }}>
      <header className="day-sheet-header">
        <span className="day-sheet-handle" aria-hidden="true" />
        <h2 ref={heading} id={titleId} tabIndex={-1}>{displayTitle}</h2>
        <button type="button" className="day-sheet-close" onClick={hide} aria-label="Cerrar detalle del día"><IconX size={23} aria-hidden="true" /></button>
      </header>
      <div className="day-sheet-content">{children}</div>
      <footer className="day-sheet-footer"><button type="button" onClick={hide}>Volver al calendario</button></footer>
    </dialog>, document.body)}
  </>
}
