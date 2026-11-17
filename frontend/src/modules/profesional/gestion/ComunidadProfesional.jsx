import { useState } from 'react'
import FacebookFeed from '../../../components/comunidad/FacebookFeed.jsx'
import Foro from '../../../components/comunidad/Foro.jsx'
import Moderacion from './Moderacion.jsx'

export default function ComunidadProfesional({ token, profile }) {
  const [tab, setTab] = useState('Facebook')
  const canModerate = profile.rol === 'Nutrióloga'
  return <div className="space-y-5">
    <nav aria-label="Secciones de Comunidad" className="flex flex-wrap gap-2 rounded-[20px] border border-[#ECE4E7] bg-white p-2">
      {(canModerate ? ['Facebook', 'Foro', 'Moderación'] : ['Facebook', 'Foro']).map(name => <button key={name} type="button"
        aria-pressed={tab === name} onClick={() => setTab(name)}
        className={'min-h-11 rounded-[14px] px-5 py-2 text-sm font-semibold ' + (tab === name ? 'bg-[#581E4B] text-white' : 'text-[#766C72] hover:bg-[#F5F0F5]')}>
        {name}
      </button>)}
    </nav>
    {tab === 'Facebook' && <FacebookFeed token={token} canManage={profile.rol === 'Nutrióloga'} />}
    {tab === 'Foro' && <Foro key={token} token={token} canModerate={canModerate} />}
    {tab === 'Moderación' && canModerate && <Moderacion token={token} />}
  </div>
}
