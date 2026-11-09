import { createContext, useCallback, useContext, useEffect, useRef } from 'react'

const NavigationContext = createContext(null)

export function UnsavedChangesProvider({ children }) {
  const dirty = useRef(false)
  const saving = useRef(false)
  const pending = useRef(null)
  const dialog = useRef(null)
  const setDirty = useCallback((value, busy = false) => { dirty.current = value; saving.current = busy }, [])
  const requestLeave = useCallback((action, cancel) => {
    if (saving.current) return
    if (!dirty.current) { action(); return }
    if (dialog.current.open) return
    pending.current = { action, cancel }
    dialog.current.showModal()
  }, [])
  function stay() {
    const operation = pending.current
    pending.current = null
    dialog.current.close()
    operation?.cancel?.()
  }
  function discard() {
    const operation = pending.current
    pending.current = null
    dirty.current = false
    dialog.current.close()
    operation?.action()
  }
  return <NavigationContext.Provider value={{ setDirty, requestLeave }}>
    {children}
    <dialog ref={dialog} aria-labelledby="unsaved-diary-title" onCancel={event => { event.preventDefault(); stay() }} className="m-auto max-w-md rounded-2xl border border-[#ECE4E7] bg-white p-6 text-[#40373C] shadow-xl backdrop:bg-black/30">
      <h2 id="unsaved-diary-title" className="font-serif text-2xl text-[#581E4B]">Tienes cambios sin guardar</h2>
      <p className="mt-3 text-sm">Puedes seguir escribiendo o descartar los cambios antes de salir.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" autoFocus onClick={stay} className="agenda-primary">Seguir escribiendo</button>
        <button type="button" onClick={discard} className="rounded-xl border border-[#D6CDD3] px-4 py-3 text-sm text-[#581E4B]">Descartar y salir</button>
      </div>
    </dialog>
  </NavigationContext.Provider>
}

export function useUnsavedChanges() {
  return useContext(NavigationContext)
}

export function usePendingChanges(dirty, busy) {
  const { setDirty, requestLeave } = useUnsavedChanges()
  useEffect(() => {
    setDirty(dirty, busy)
    function beforeUnload(event) {
      if (dirty || busy) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      setDirty(false)
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [dirty, busy, setDirty])
  return { requestLeave, setDirty }
}
