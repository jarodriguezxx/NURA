import { useState } from 'react'
import TalleresAdmin from './TalleresAdmin.jsx'
import AdminProgramas from '../gestion/AdminProgramas.jsx'
import SeccionEnPreparacion from '../../../components/SeccionEnPreparacion.jsx'

const buttonTab = 'inline-flex min-h-[44px] items-center rounded-[12px] px-4 text-[13px] font-semibold'

const TABS = ['Cursos', 'Talleres', 'Eventos']

// The specialists' "Actividades" section: courses (formerly the whole module), workshops
// (design pending) and events (kept as they were).
export default function GestionTalleres({ token, eventos, onEventos }) {
  const [tab, setTab] = useState('Cursos')

  return (
    <div className="space-y-5">
      <nav aria-label="Elementos administrables"
        className="flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5">
        {TABS.map(nombre => (
          <button key={nombre} type="button" aria-pressed={tab === nombre} onClick={() => setTab(nombre)}
            className={buttonTab + ' ' + (tab === nombre ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {nombre}
          </button>
        ))}
      </nav>
      {tab === 'Cursos' && <TalleresAdmin token={token} />}
      {tab === 'Talleres' && (
        <SeccionEnPreparacion titulo="Talleres"
          descripcion="Los talleres presenciales y en vivo que organices aparecerán aquí, con su lista de interesados." />
      )}
      {tab === 'Eventos' && <AdminProgramas eventos={eventos} onEventos={onEventos} />}
    </div>
  )
}
