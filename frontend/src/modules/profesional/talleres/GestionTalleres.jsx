import { useEffect, useState } from 'react'
import TalleresAdmin from './TalleresAdmin.jsx'

const buttonTab = 'inline-flex min-h-[44px] items-center rounded-[12px] px-4 text-[13px] font-semibold'

// Las pestañas filtran la misma lista real de actividades por tipo_programa.
const TABS = ['Todas', 'Cursos', 'Talleres', 'Eventos', 'Conferencias']
const TIPO_DE_TAB = { Cursos: 'Curso', Talleres: 'Taller', Eventos: 'Evento', Conferencias: 'Conferencia' }
const VACIO = {
  Todas: 'Aún no hay actividades',
  Cursos: 'Aún no hay cursos',
  Talleres: 'Aún no hay talleres',
  Eventos: 'Aún no hay eventos',
  Conferencias: 'Aún no hay conferencias',
}

export default function GestionTalleres({ token, actividadInicial = null }) {
  const [tab, setTab] = useState('Todas')
  // La actividad abierta desde el Inicio se consume una sola vez: cambiar de
  // pestaña no debe volver a abrir el detalle.
  const [inicial, setInicial] = useState(actividadInicial)
  useEffect(() => { if (inicial) setInicial(null) }, [inicial])

  return (
    <div className="space-y-5">
      <nav aria-label="Tipos de actividades"
        className="flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5">
        {TABS.map(nombre => (
          <button key={nombre} type="button" aria-pressed={tab === nombre} onClick={() => setTab(nombre)}
            className={buttonTab + ' ' + (tab === nombre ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {nombre}
          </button>
        ))}
      </nav>
      <TalleresAdmin key={tab} token={token} tipoInicial={TIPO_DE_TAB[tab] || ''} vacio={VACIO[tab]} idInicial={inicial} />
    </div>
  )
}
