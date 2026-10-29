import { useEffect, useRef } from 'react'
import BrandLogo from './BrandLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'

const headingClass = 'font-serif text-3xl font-semibold leading-tight text-[#581E4B] dark:text-[#F1E6EE] lg:text-[44px]'

export default function DashboardLayout({ subtitle, tag, sections, active, onSelect, profile, onLogout, status, title, description, headerActions, children }) {
  const heading = useRef(null)
  const previousSection = useRef(active)
  useEffect(() => {
    if (previousSection.current !== active) heading.current?.focus()
    previousSection.current = active
  }, [active])
  const initials = profile.nombre
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="flex min-h-screen bg-[#FCFAF2] text-[#40373C] transition-colors duration-300 dark:bg-[#1C181B] dark:text-[#E6DFE3] lg:h-screen lg:overflow-hidden lg:flex-row flex-col">
      
      {/* Sidebar con soporte Dark */}
      <aside className="flex w-full flex-col gap-5 border-b border-[#ECE4E7] bg-white p-5 transition-colors duration-300 dark:border-[#383034] dark:bg-[#272024] lg:w-[250px] lg:h-screen lg:overflow-y-auto lg:shrink-0 lg:gap-8 lg:border-b-0 lg:border-r lg:p-8 lg:pr-6">
        <div>
          <div className="flex items-center gap-3">
            <BrandLogo className="h-[56px] w-[56px] lg:h-[64px] lg:w-[64px]" decorative />
            <span className="font-serif text-3xl font-bold text-[#581E4B] dark:text-[#F1E6EE]">NURA</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#766C72] dark:text-[#A89CA2]">{subtitle}</p>
        </div>

        <nav aria-label="Menú principal" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {sections.map(({ name, icon: Icon }) => (
            <button
              type="button"
              key={name}
              className={
                'flex min-h-12 items-center gap-3.5 rounded-[12px] px-3 text-left text-sm transition-all duration-200 ' +
                (active === name
                  ? 'bg-[#FCFAF2] font-semibold text-[#581E4B] dark:bg-[#383034] dark:text-[#F1E6EE]'
                  : 'text-[#617223] hover:bg-[#FCFAF2] dark:text-[#B1C36D] dark:hover:bg-[#31292D]')
              }
              aria-current={active === name ? 'page' : undefined}
              onClick={() => onSelect(name)}
            >
              <Icon size={22} stroke={1.5} className="w-6 shrink-0 text-center" aria-hidden />
              {name}
            </button>
          ))}
        </nav>

        <div className="mt-auto flex flex-row items-center justify-between gap-5 lg:flex-col lg:items-stretch">
          <div className="flex items-center gap-3">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ECEFDF] text-[13px] font-bold text-[#617223] dark:bg-[#383D24] dark:text-[#C5D883]"
              aria-hidden="true"
            >
              {initials}
            </span>
            <div>
              <strong className="text-[13px] font-semibold text-[#40373C] dark:text-[#E6DFE3]">{profile.nombre}</strong>
              <small className="block text-xs leading-relaxed text-[#766C72] dark:text-[#A89CA2]">{profile.rol}</small>
            </div>
          </div>
          <button
            className="h-12 rounded-[12px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] transition-colors hover:bg-[#FCFAF2] dark:border-[#52444C] dark:text-[#F1E6EE] dark:hover:bg-[#362D32]"
            onClick={onLogout}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Área principal con scroll independiente y botón de Tema */}
      <main id="main-content" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-5 py-7 lg:h-screen lg:overflow-y-auto lg:px-10 lg:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold tracking-[0.11em] text-[#617223] dark:text-[#B1C36D]">{tag}</span>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] text-[#766C72] dark:border-[#52444C] dark:text-[#A89CA2]">
              Datos de ejemplo · Demo D3
            </span>
          </div>
        </div>

        {status && <p className="mt-2 text-sm text-[#766C72] dark:text-[#A89CA2]">{status}</p>}

        <div className="mb-8 mt-5 flex flex-wrap items-center justify-between gap-5">
          <div key={active} className="enter-title">
            <h1 ref={heading} tabIndex={-1} className={headingClass}>{title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#766C72] dark:text-[#A89CA2]">{description}</p>
          </div>
          {headerActions}
        </div>

        <div key={active} className="enter-content">
         {children}
        </div>
      </main>
    </div>
  )
}