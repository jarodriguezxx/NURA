import { useEffect, useRef, useState } from 'react'
import BrandLogo from './BrandLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { IconSparkles } from '@tabler/icons-react'
import { abrirAsistente } from '../modules/chatbot/abrirAsistente.js'
import { fetchAvatarUrl } from '../services/perfil.js'



function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  )
}

export default function DashboardLayout({ subtitle, tag, sections, active, onSelect, profile, onProfile, onLogout, token, avatarVersion = 0, status, title, headerActions, notifications, assistant = false, contentClassName = '', children }) {
  const heading = useRef(null)
  const previousSection = useRef(active)
  const menuRef = useRef(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState(null)
  const hasAvatar = Boolean(profile.tiene_avatar)

  useEffect(() => {
    let live = true
    let url = null
    setAvatarUrl(null)
    if (token && hasAvatar) {
      fetchAvatarUrl(token).then(next => {
        url = next
        if (live) setAvatarUrl(next)
        else if (next) URL.revokeObjectURL(next)
      }).catch(() => {})
    }
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [token, hasAvatar, avatarVersion])

  useEffect(() => {
    if (previousSection.current !== active) heading.current?.focus()
    previousSection.current = active
  }, [active])

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const initials = profile.nombre
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="nura-app flex flex-col">
      {/* Barra superior */}
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/55 backdrop-blur-xl dark:border-white/10 dark:bg-[#1c1820]/60">
        <div className={`mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between gap-4 px-5 lg:h-[72px] lg:px-10 ${assistant ? 'dashboard-has-assistant' : ''}`}>
          <div className="dashboard-brand flex shrink-0 items-center gap-2.5">
            <BrandLogo className="h-10 w-9" decorative />
            <span className="brand-wordmark dashboard-wordmark text-ink dark:text-[#f1e6ee]">Flor de higo<small>Florece desde tu interior</small></span>
          </div>

          {/* Pestañas (escritorio) */}
          <nav aria-label="Menú principal" className="hidden min-w-0 flex-1 justify-center md:flex">
            <ul className="flex max-w-full items-center gap-7 overflow-x-auto px-2 [scrollbar-width:none]">
              {sections.map(({ name }) => (
                <li key={name} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelect(name)}
                    aria-current={active === name ? 'page' : undefined}
                    className={
                      'border-b-2 py-2 text-[13px] transition-colors ' +
                      (active === name
                        ? 'border-ink font-medium text-ink dark:border-[#f1e6ee] dark:text-[#f1e6ee]'
                        : 'border-transparent text-muted hover:text-ink dark:text-[#a89ca2] dark:hover:text-[#f1e6ee]')
                    }
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2" ref={menuRef}>
            {assistant && <button id="dashboard-mobile-assistant" type="button"
              aria-label="Abrir el Asistente NURA" aria-haspopup="dialog" title="Asistente"
              onClick={abrirAsistente}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-lila-100 text-lila-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7] md:hidden">
              <IconSparkles size={22} stroke={1.7} aria-hidden="true" />
            </button>}
            {notifications || <button
              type="button"
              aria-label="Notificaciones"
              className="grid h-10 w-10 place-items-center rounded-full text-muted transition-colors hover:bg-white/70 dark:text-[#a89ca2] dark:hover:bg-white/10"
            >
              <BellIcon />
            </button>}

            <div className="relative">
              <button
                type="button"
                aria-label="Menú de cuenta"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-lila-100 text-[13px] font-semibold text-lila-700 ring-2 ring-white/80 dark:bg-[#3a2f4d] dark:text-[#e6d9f7] dark:ring-white/10"
              >
                {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full rounded-full object-cover"
                  onError={() => setAvatarUrl(null)} /> : initials}
              </button>

              {menuOpen && (
                <div role="menu" className="nura-card nura-popover absolute right-0 top-12 z-40 w-64 !rounded-[22px] p-4">
                  <div className="border-b border-black/5 pb-3 dark:border-white/10">
                    <strong className="block text-sm font-semibold text-ink dark:text-[#f1e6ee]">{profile.nombre}</strong>
                    <small className="block text-xs text-muted dark:text-[#a89ca2]">{profile.rol}</small>
                  </div>
                  <div className="flex items-center justify-between py-3 text-sm text-muted dark:text-[#a89ca2]">
                    <span>Tema</span>
                    <ThemeToggle />
                  </div>
                  {onProfile && (
                    <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onProfile() }} className="nura-btn nura-btn-ghost mb-2 w-full">
                    Mi perfil
                    </button>
                    )}
                  <button type="button" role="menuitem" onClick={onLogout} className="nura-btn nura-btn-soft w-full">
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Contenido */}
      <main id="main-content" tabIndex={-1} className={`mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-5 pb-28 pt-8 md:pb-14 lg:px-10 lg:pt-12 ${contentClassName}`}>
        {(tag || subtitle) && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {tag && <span className="nura-chip tracking-[0.08em]">{tag}</span>}
            {subtitle && <span className="text-xs text-muted dark:text-[#a89ca2]">{subtitle}</span>}
          </div>
        )}

        {status && <p className="mb-2 text-sm text-muted dark:text-[#a89ca2]">{status}</p>}

        {title && <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div key={active} className="enter-title">
            <h1 ref={heading} tabIndex={-1} className="text-3xl font-medium leading-tight tracking-tight text-ink dark:text-[#f1e6ee] lg:text-[44px]">
              {title}
            </h1>
          </div>
          {headerActions}
        </div>}

        <div key={active} className="enter-content">
          {children}
        </div>
      </main>

      {/* Navegación inferior (móvil) */}
      <nav aria-label="Menú principal móvil" className="fixed inset-x-0 bottom-0 z-30 border-t border-white/60 bg-white/70 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-white/10 dark:bg-[#1c1820]/75 md:hidden">
        <ul className="flex snap-x snap-proximity overflow-x-auto px-2 [scrollbar-width:thin]">
          {sections.map(({ name, icon: Icon }) => (
            <li key={name} className="w-24 shrink-0 snap-start">
              <button
                type="button"
                onClick={() => onSelect(name)}
                aria-current={active === name ? 'page' : undefined}
                className={
                  'flex h-full w-full flex-col items-center gap-1 border-t-2 px-2 py-2.5 text-[11px] transition-colors ' +
                  (active === name
                    ? 'border-lila-500 font-medium text-lila-700 dark:text-[#e6d9f7]'
                    : 'border-transparent text-muted dark:text-[#a89ca2]')
                }
              >
                <Icon size={22} stroke={1.5} aria-hidden />
                <span className="min-h-[2.5em] w-full whitespace-normal text-center leading-tight">{name}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
