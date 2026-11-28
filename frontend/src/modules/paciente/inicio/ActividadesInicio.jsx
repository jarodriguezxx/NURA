import { IconArrowRight, IconSchool } from '@tabler/icons-react'
import { actionLink, chip, muted, shortDate } from '../../../components/CalendarioSeccion.jsx'
import { actividadTerminada } from '../actividades/vigenciaActividades.js'

function rangoFechas(actividad) {
  const inicio = String(actividad.fecha_inicio || '').slice(0, 10)
  const fin = String(actividad.fecha_fin || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return 'Fechas por definir'
  if (!fin || fin === inicio) return `El ${shortDate(inicio)}`
  return `Del ${shortDate(inicio)} al ${shortDate(fin)}`
}

export default function ActividadesInicio({ actividades, loading, error, onVer }) {
  const inscritas = (actividades || [])
    .filter(item => (item.inscrito || item.inscrita) && !actividadTerminada(item))

  return <section aria-label="Tus actividades" className="nura-card p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink dark:text-[#f1e6ee]">Tus actividades</h2>
        <p className={muted + ' mt-1'}>Fechas de inicio y cierre de tus inscripciones.</p>
      </div>
      <button type="button" className={actionLink} onClick={onVer}>
        Ver mis actividades <IconArrowRight size={15} aria-hidden="true" />
      </button>
    </div>

    {loading && <p role="status" className={muted + ' mt-4'}>Consultando tus actividades…</p>}
    {error && <p role="alert" className={muted + ' mt-4'}>{error}</p>}
    {!loading && !error && inscritas.length === 0 && (
      <p className={muted + ' mt-4'}>Aún no tienes actividades inscritas. Explora las disponibles cuando quieras.</p>
    )}

    {inscritas.length > 0 && <ul className="mt-4 grid gap-3 sm:grid-cols-2">
      {inscritas.map(actividad => <li key={actividad.id}
        className="rounded-xl border border-line bg-white/70 p-4 dark:border-white/10 dark:bg-[#2a2330]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={chip + ' gap-2 bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'}>
            <IconSchool size={14} aria-hidden="true" /> {actividad.tipo_programa}
          </span>
        </div>
        <h3 className="mt-3 break-words font-semibold leading-snug text-ink dark:text-[#f1e6ee]">{actividad.nombre}</h3>
        <p className={muted + ' mt-2'}>{rangoFechas(actividad)}</p>
        {actividad.numero_sesiones > 0 && (
          <p className="mt-1 text-xs text-muted">
            {actividad.numero_sesiones} {actividad.numero_sesiones === 1 ? 'sesión' : 'sesiones'}
          </p>
        )}
      </li>)}
    </ul>}
  </section>
}
