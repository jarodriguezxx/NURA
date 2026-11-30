import { useEffect, useState } from 'react'
import {
  IconCalendarEvent,
  IconPencil,
  IconPlus,
  IconSchool,
  IconSearch,
  IconTrash,
  IconUsersGroup,
} from '@tabler/icons-react'
import { fetchWorkshops } from '../../../services/talleres.js'
import { chipConteo, chipDuracion, chipModalidad, chipPalabra } from '../../../components/chips.js'
import { precioActividad } from '../../../components/precioActividad.js'
import TallerDetalle from './TallerDetalle.jsx'
import EliminarCursoDialog from './EliminarCursoDialog.jsx'
import TallerForm from './TallerForm.jsx'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillBorrador = 'inline-flex items-center gap-1.5 rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const pillSolicitud = 'inline-flex rounded-full bg-[#FDF0E4] px-3 py-1.5 text-[11px] font-semibold text-[#8A4D1A]'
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

export default function TalleresAdmin({ token, tipoInicial = '', vacio = 'Aún no hay actividades', idInicial = null }) {
  const [talleres, setTalleres] = useState(null)
  const [error, setError] = useState('')
  const [eliminar, setEliminar] = useState(null)
  const [aviso, setAviso] = useState('')
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState('')
  const [tipo, setTipo] = useState(tipoInicial)
  const [form, setForm] = useState(null) // { taller: null para crear }
  const [abierto, setAbierto] = useState(idInicial)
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

  function guardado() {
    setForm(null)
    setError('')
    setRecargar(valor => valor + 1)
  }

  const resultados = (talleres || []).filter(taller => !tipo || taller.tipo_programa === tipo)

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
        <h2 className="font-serif text-3xl font-semibold text-[#581E4B]">Gestionar actividades</h2>
        <p className="mt-2 text-sm text-[#6F636B]">Publica actividades y revisa sus solicitudes de ingreso.</p>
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
            <label className={label} htmlFor="taller-tipo">Tipo</label>
            <select id="taller-tipo" value={tipo} onChange={event => setTipo(event.target.value)} className={input + ' sm:w-44'}>
              <option value="">Todos los tipos</option>
              <option>Curso</option><option>Taller</option><option>Evento</option><option>Conferencia</option>
            </select>
          </div>
          <div>
            <label className={label} htmlFor="taller-filtro">Estado</label>
            <select id="taller-filtro" value={estado} onChange={event => setEstado(event.target.value)} className={input + ' sm:w-44'}>
              <option value="">Todos los estados</option><option>Borrador</option><option>Publicado</option><option>Cerrado</option>
            </select>
          </div>
        </div>
        <button type="button" className={primary} onClick={() => { setError(''); setForm({ taller: null }) }}>
          <IconPlus size={18} aria-hidden /> Crear actividad
        </button>
      </div>

      {error && <p role="alert" className={errorClass}>{error}</p>}

      {aviso && <p role="status" className="rounded-xl bg-[#F3F7E8] p-3 text-sm text-[#4C5C1B]">{aviso}</p>}
      {eliminar && <EliminarCursoDialog token={token} taller={eliminar} onCancel={() => setEliminar(null)}
        onDeleted={id => {
          setTalleres(actuales => actuales?.filter(taller => taller.id !== id) ?? [])
          setEliminar(null)
          setAviso('Actividad eliminada correctamente.')
          setRecargar(valor => valor + 1)
        }} />}
      {talleres === null && <p className="text-sm text-[#766C72]">Cargando actividades…</p>}

      {!error && talleres !== null && resultados.length === 0 && (
        <section className={card + ' text-center'}>
          <span className="mx-auto grid size-12 place-items-center rounded-[14px] bg-[#ECEFDF] text-[#617223]" aria-hidden>
            <IconSchool size={22} stroke={1.5} />
          </span>
          <h3 className="mt-4 font-serif text-xl font-semibold text-[#40373C]">
            {q || tipo || estado ? 'No hay actividades con esos filtros' : vacio}
          </h3>
        </section>
      )}

      {!error && resultados.length > 0 && (
        <ul aria-label="Actividades de la especialista" className="grid gap-5 lg:grid-cols-2">
          {resultados.map(taller => (
            <li key={taller.id} className="min-w-0">
              <article className={card + ' flex h-full flex-col gap-4'}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={pill}><IconSchool size={14} aria-hidden /> {taller.tipo_programa}</span>
                  <EstadoChip estado={taller.estado} />
                </div>

                <div className="space-y-2">
                  <h3 className="break-words font-serif text-xl font-semibold text-[#40373C]">{taller.nombre}</h3>
                  {taller.descripcion && (
                    <p className="line-clamp-3 break-words text-sm leading-relaxed text-[#766C72]">{taller.descripcion}</p>
                  )}
                </div>

                {taller.palabras_clave?.length > 0 && (
                  <ul aria-label="Palabras clave" className="flex flex-wrap gap-2">
                    {taller.palabras_clave.map(palabra => <li key={palabra} className={chipPalabra}>{palabra}</li>)}
                  </ul>
                )}

                <ul aria-label="Datos de la actividad" className="flex flex-wrap gap-2">
                  <li className={chipDuracion + ' gap-1'}>
                    <IconCalendarEvent size={13} aria-hidden />
                    {Fecha(taller.fecha_inicio)}{taller.fecha_fin && taller.fecha_fin !== taller.fecha_inicio && <> → {Fecha(taller.fecha_fin)}</>}
                  </li>
                  <li className={chipModalidad}>{taller.modalidad}</li>
                  <li className={chipConteo + ' gap-1'}>
                    <IconUsersGroup size={13} aria-hidden /> {taller.inscritas}/{taller.cupo_maximo} inscritas
                  </li>
                  <li className={chipConteo}>{taller.actividades} {taller.actividades === 1 ? 'ficha' : 'fichas'}</li>
                  {taller.precio_centavos != null && <li className={chipConteo}>{precioActividad(taller.precio_centavos)}</li>}
                  {taller.solicitudes > 0 && (
                    <li className={pillSolicitud}>
                      {taller.solicitudes} {taller.solicitudes === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}
                    </li>
                  )}
                </ul>

                <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1">
                  <button type="button" className={actionLink + ' min-h-11'}
                    aria-label={'Administrar ' + taller.nombre} onClick={() => setAbierto(taller.id)}>
                    Administrar <span aria-hidden>→</span>
                  </button>
                  <button type="button" className={actionLink + ' min-h-11'}
                    aria-label={'Editar datos de ' + taller.nombre} onClick={() => setForm({ taller })}>
                    <IconPencil size={15} aria-hidden /> Editar datos
                  </button>
                  <button type="button" className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-[#8B2C41] hover:underline"
                    aria-label={'Eliminar ' + taller.nombre} onClick={() => { setAviso(''); setEliminar(taller) }}>
                    <IconTrash size={15} aria-hidden /> Eliminar {taller.tipo_programa?.toLowerCase() || 'curso'}
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
