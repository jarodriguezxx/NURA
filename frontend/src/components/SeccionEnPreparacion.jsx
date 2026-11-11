import { IconClock } from '@tabler/icons-react'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'

// Placeholder for the sections that are designed but not built yet (Talleres, Eventos).
export default function SeccionEnPreparacion({ titulo, descripcion }) {
  return (
    <section className={card + ' text-center'}>
      <span className="mx-auto grid size-12 place-items-center rounded-[14px] bg-[#ECEFDF] text-[#617223]" aria-hidden>
        <IconClock size={22} stroke={1.5} />
      </span>
      <p className={eyebrow + ' mt-4'}>PRÓXIMAMENTE</p>
      <h3 className="mt-3 font-serif text-xl font-semibold text-[#40373C]">
        {titulo} estará disponible pronto
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
        {descripcion || 'Estamos preparando esta sección. Vuelve más tarde para verla.'}
      </p>
    </section>
  )
}
