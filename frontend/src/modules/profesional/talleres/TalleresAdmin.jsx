import { useEffect, useState } from 'react'
import {
  IconCalendarEvent,
  IconPencil,
  IconPlus,
  IconSchool,
  IconSearch,
  IconUsersGroup,
} from '@tabler/icons-react'
import { fetchWorkshops } from '../../../services/talleres.js'
import { chipConteo, chipDuracion, chipModalidad, chipPalabra } from '../../../components/chips.js'
import TallerDetalle from './TallerDetalle.jsx'
import TallerForm from './TallerForm.jsx'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillBorrador = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const pillSolicitud = 'inline-flex items-center gap-1.5 rounded-full bg-[#FDF0E4] px-3 py-1.5 text-[11px] font-semibold text-[#9A5B1E]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'

function EstadoChip({ estado }) {
  const clase = estado === 'Publicado' ? pill : estado === 'Cerrado' ? pillBorrador : pillLavanda
  return <span className={clase}>{estado}</span>
}

function Fecha(iso) {
  if (!iso) return 'Sin fecha'
  const [anio, mes, dia] = String(iso).slice(0, 10).split('-').map(Number)
  if (!anio) return 'Sin fecha'
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(anio, mes - 1, dia))
}

export default function TalleresAdmin({ token }) {
  const [talleres, setTalleres] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState('')
  const [form, setForm] = useState(null) // { taller: null para crear }
  const [abierto, setAbierto] = useState(null)
  const [recargar, setRecargar] = useState(0) // bumped on return so the list refetches

  useEffect(() => {
    let vigente = true
    const timer = setTimeout(async () => {
      try {
        const lista = await fetchWorkshops(token, { q, estado })
        if (vigente) { setTalleres(lista); setError('') }
      } catch (failure) {
        if (vigente) { setTalleres([]); setError(failure.message) }
      }
    }, q ? 300 : 0)
    return () => { vigente = false; clearTimeout(timer) }
  }, [token, q, estado, recargar])

  function guardado(taller) {
    setForm(null)
    setError('')
    setTalleres(previo => {
      const lista = previo || []
      return taller.id && lista.some(item => item.id === taller.id)
        ? lista.map(item => (item.id === taller.id ? { ...item, ...taller } : item))
        : [{ ...taller, inscritas: taller.inscritas ?? 0, actividades: taller.actividades ?? 0,
             solicitudes: taller.solicitudes ?? 0 }, ...lista]
    })
  }

  if (abierto !== null) {
    // Returning resets the list to the loading state: recargar re-runs the effect above,
    // otherwise it would stay on "Cargando talleres…" forever (deps never changed).
    return (
      <TallerDetalle token={token} tallerId={abierto}
        onVolver={() => { setAbierto(null); setTalleres(null); setRecargar(valor => valor + 1) }} />
    )
  }

  if (form) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => { setForm(null); setError('') }} className={actionLink}>
          ← Volver sin guardar
        </button>
        <TallerForm token={token} taller={form.taller} onGuardado={guardado} onCancel={() => { setForm(null); setError('') }} />
        {error && <p role="alert" className={errorClass}>{error}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Gestión de cursos</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Tus cursos, en un solo lugar</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Crea el curso, revisa las solicitudes de quienes quieren entrar y las evidencias que envían las
          participantes. Todo lo que suban se guarda en Google Drive dentro de la carpeta del curso.
        </p>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className={label} htmlFor="taller-buscar">Buscar</label>
            <span className="relative block">
              <IconSearch size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#766C72]" />
              <input id="taller-buscar" value={q} onChange={event => setQ(event.target.value)}
                className={input + ' pl-9 sm:w-64'} placeholder="Nombre o descripción" />
            </span>
          </div>
          <div>
            <label className={label} htmlFor="taller-filtro">Estado</label>
            <select id="taller-filtro" value={estado} onChange={event => setEstado(event.target.value)} className={input + ' sm:w-44'}>
              <option value="">Todos</option><option>Borrador</option><option>Publicado</option><option>Cerrado</option>
            </select>
          </div>
        </div>
        <button type="button" className={primary} onClick={() => { setError(''); setForm({ taller: null }) }}>
          <IconPlus size={18} aria-hidden /> Crear curso
        </button>
      </div>

      {error && <p role="alert" className={errorClass}>{error}</p>}

      {talleres === null && <p className="text-sm text-[#766C72]">Cargando tus cursos…</p>}

      {talleres !== null && talleres.length === 0 && (
        <section className={card + ' text-center'}>
          <span className="mx-auto grid size-12 place-items-center rounded-[14px] bg-[#ECEFDF] text-[#617223]" aria-hidden>
            <IconSchool size={22} stroke={1.5} />
          </span>
          <h3 className="mt-4 font-serif text-xl font-semibold text-[#40373C]">Aún no hay cursos</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
            {q || estado ? 'Ningún curso coincide con tu búsqueda.' : 'Crea el primero para empezar a trabajar con tus participantes.'}
          </p>
          {!q && !estado && (
            <button type="button" className={primary + ' mt-5'} onClick={() => setForm({ taller: null })}>
              <IconPlus size={18} aria-hidden /> Crear curso
            </button>
          )}
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {(talleres || []).map(taller => (
          <article key={taller.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={pill}><IconSchool size={14} aria-hidden /> Curso</span>
              <span className="flex flex-wrap items-center gap-2">
                {taller.solicitudes > 0 && (
                  <span className={pillSolicitud}>
                    <IconUsersGroup size={13} aria-hidden />
                    {taller.solicitudes} solicitud{taller.solicitudes > 1 ? 'es' : ''} pendiente{taller.solicitudes > 1 ? 's' : ''}
                  </span>
                )}
                <EstadoChip estado={taller.estado} />
              </span>
            </div>
            <h3 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{taller.nombre}</h3>
            {taller.descripcion && <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">{taller.descripcion}</p>}
            {(taller.palabras_clave || []).length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {taller.palabras_clave.map(palabra => (
                  <li key={palabra} className={chipPalabra}>{palabra}</li>
                ))}
              </ul>
            )}
            <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
              <li className={chipDuracion}>
                <IconCalendarEvent size={12} aria-hidden className="mr-1 inline" />
                {Fecha(taller.fecha_inicio)}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
              </li>
              <li className={chipModalidad}>{taller.modalidad}</li>
              <li className={chipConteo}>
                <IconUsersGroup size={12} aria-hidden className="mr-1 inline" />
                {taller.inscritas}/{taller.cupo_maximo} inscritas
              </li>
              <li className={chipConteo}>{taller.actividades} actividades</li>
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <button type="button" className={actionLink} onClick={() => setAbierto(taller.id)}>
                Administrar curso →
              </button>
              <button type="button" className={actionLink} onClick={() => { setError(''); setForm({ taller }) }}>
                <IconPencil size={15} aria-hidden /> Editar datos
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
