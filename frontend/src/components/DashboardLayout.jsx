import BrandLogo from './BrandLogo.jsx'

const headingClass = 'font-serif text-3xl font-semibold leading-tight text-[#581E4B] lg:text-[44px]'

export default function DashboardLayout({ subtitle, tag, sections, active, onSelect, profile, onLogout, status, title, description, headerActions, children }) {
  const initials = profile.nombre
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    /* 1. Cambio aquí: agregamos h-screen y overflow-hidden en el contenedor principal */
    <div className="flex min-h-screen lg:h-screen lg:overflow-hidden flex-col bg-[#FCFAF2] text-[#40373C] lg:flex-row">
      
      {/* 2. Cambio aquí: agregamos lg:h-screen y lg:overflow-y-auto en el aside (sidebar) */}
      <aside className="flex w-full flex-col gap-5 border-b border-[#ECE4E7] bg-white p-5 lg:w-[250px] lg:h-screen lg:overflow-y-auto lg:shrink-0 lg:gap-8 lg:border-b-0 lg:border-r lg:p-8 lg:pr-6">
        <div>
          <div className="flex items-center gap-3">
            <BrandLogo className="h-[56px] w-[56px] lg:h-[64px] lg:w-[64px]" decorative />
            <span className="font-serif text-3xl font-bold text-[#581E4B]">NURA</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#766C72]">{subtitle}</p>
        </div>
        <nav aria-label="Menú principal" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {sections.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={
                'flex min-h-12 items-center gap-3.5 rounded-[12px] px-3 text-left text-sm ' +
                (active === name
                  ? 'bg-[#FCFAF2] font-semibold text-[#581E4B]'
                  : 'text-[#617223] hover:bg-[#FCFAF2]')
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
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ECEFDF] text-[13px] font-bold text-[#617223]"
              aria-hidden="true"
            >
              {initials}
            </span>
            <div>
              <strong className="text-[13px] font-semibold text-[#40373C]">{profile.nombre}</strong>
              <small className="block text-xs leading-relaxed text-[#766C72]">{profile.rol}</small>
            </div>
          </div>
          <button
            className="h-12 rounded-[12px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]"
            onClick={onLogout}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* 3. Cambio aquí: agregamos lg:h-screen y lg:overflow-y-auto en la etiqueta main */}
      <main className="mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-5 py-7 lg:h-screen lg:overflow-y-auto lg:px-10 lg:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold tracking-[0.11em] text-[#617223]">{tag}</span>
          <span className="rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] text-[#766C72]">
            Datos de ejemplo · Demo D3
          </span>
        </div>
        {status && <p className="mt-2 text-sm text-[#766C72]">{status}</p>}
        <div className="mb-8 mt-5 flex flex-wrap items-center justify-between gap-5">
          <div>
            <h1 className={headingClass}>{title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#766C72]">{description}</p>
          </div>
          {headerActions}
        </div>
        {children}
      </main>
    </div>
  )
}