import { useState } from 'react'
import FacebookFeed from '../../../components/comunidad/FacebookFeed.jsx'
import Foro from '../../../components/comunidad/Foro.jsx'

export default function CommunityFeed({ token }) {
  const [view, setView] = useState('facebook')
  return <div className="nura-community space-y-6">
    <nav aria-label="Secciones de Comunidad" className="community-nav flex flex-wrap gap-2 rounded-[20px] border p-2">
      {[['facebook', 'Facebook'], ['foro', 'Foro']].map(([key, name]) => (
        <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
          className="community-nav-button min-h-11 rounded-[14px] px-5 py-2 text-sm font-semibold transition">
          {name}
        </button>
      ))}
    </nav>
    {view === 'facebook' && <FacebookFeed token={token} />}
    {view === 'foro' && <Foro key={token} token={token} />}
  </div>
}
