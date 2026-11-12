import { useState } from 'react'
import FacebookFeed from '../../../components/comunidad/FacebookFeed.jsx'
import Foro from '../../../components/comunidad/Foro.jsx'

export default function CommunityFeed({ token }) {
  const [view, setView] = useState('facebook')
  return <div className="space-y-6">
    <nav aria-label="Secciones de Comunidad" className="flex flex-wrap gap-2 rounded-[20px] border border-[#ECE4E7] bg-white p-2">
      {[['facebook', 'Facebook'], ['foro', 'Foro']].map(([key, name]) => (
        <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
          className={'min-h-11 rounded-[14px] px-5 py-2 text-sm font-semibold transition ' +
            (view === key ? 'bg-[#581E4B] text-white' : 'text-[#766C72] hover:bg-[#F5F0F5]')}>
          {name}
        </button>
      ))}
    </nav>
    {view === 'facebook' && <FacebookFeed token={token} />}
    {view === 'foro' && <Foro key={token} token={token} />}
  </div>
}
