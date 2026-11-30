import UpcomingActivities from './UpcomingActivities.jsx'
import MisTalleres from '../talleres/MisTalleres.jsx'

export const VISTAS_ACTIVIDAD = ['Disponibles', 'Mis actividades']

const tab = 'min-h-11 rounded-xl px-4 text-sm font-semibold'

// Sección única de Actividades del paciente: el catálogo disponible y las
// inscripciones confirmadas comparten la misma entrada de menú.
export default function ActividadesPaciente({ token, profile, vista, onVista, actividadInicial, fichaInicial, pagoInicial, onAbrirListado }) {
  return (
    <div className="space-y-5">
      <nav aria-label="Vistas de actividades" className="flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5">
        {VISTAS_ACTIVIDAD.map(opcion => (
          <button key={opcion} type="button" aria-pressed={vista === opcion}
            onClick={() => { if (vista !== opcion) onVista(opcion) }}
            className={tab + ' ' + (vista === opcion ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {opcion}
          </button>
        ))}
      </nav>
      {vista === 'Mis actividades'
        ? <MisTalleres token={token} actividadInicial={actividadInicial} fichaInicial={fichaInicial}
          onExplore={() => onVista('Disponibles')} onAbrirListado={onAbrirListado} />
        : <UpcomingActivities token={token} profile={profile} pagoInicial={pagoInicial}
          onMyActivities={() => onVista('Mis actividades')} />}
    </div>
  )
}
