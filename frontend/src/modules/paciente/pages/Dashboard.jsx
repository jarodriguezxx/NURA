import BrandLogo from '../../../components/BrandLogo.jsx'
import "../dashboard.css"
import { useState } from 'react'

const sections = ['Inicio', 'Mi perfil', 'Citas', 'Seguimiento']
const icons = ['⌂', '◉', '▦', '↗']

export default function Dashboard({ profile, health, onLogout }) {
  const [section, setSection] = useState('Inicio')
  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div><div className="dashboard-brand"><BrandLogo className="dashboard-brand-logo" decorative /><span className="brand">NURA</span></div><p>Tu bienestar, acompañado.</p></div>
        <nav aria-label="Menú principal">
          {sections.map((item, index) => (
            <button key={item} className={'nav-item ' + (section === item ? 'active' : '')}
              aria-current={section === item ? 'page' : undefined} onClick={() => setSection(item)}>
              <span aria-hidden="true">{icons[index]}</span>{item}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="user"><span className="avatar" aria-hidden="true">ML</span><div><strong>{profile.nombre}</strong><small>{profile.rol}</small></div></div>
          <button className="logout" onClick={onLogout}>Cerrar sesión</button>
        </div>
      </aside>
      <main className="dashboard-main">
        <div className="page-heading"><span className="tag">MI ESPACIO DE BIENESTAR</span><span className="demo-badge">Datos de ejemplo · Demo D3</span></div>
        <p className="intro">React activo · {health.backend} conectado · Perfil autorizado con JWT</p>
        <h1>{section === 'Inicio' ? 'Hola, ' + profile.nombre.split(' ')[0] : section}</h1>
        <p className="intro">{section === 'Inicio' ? 'Cada pequeño paso cuenta. Este es tu espacio para cuidar de ti.' : 'Tu acompañamiento, en un solo lugar.'}</p>

        {section === 'Inicio' && <>
          <div className="summary-grid">
            <article className="summary-card">
              <span className="card-icon" aria-hidden="true">▦</span><h2>Próxima cita</h2>
              <strong className="metric">Jueves · 10:00</strong><p>Consulta de nutrición<br />Dra. Andrea Ruiz · En línea</p>
              <button className="text-button" onClick={() => setSection('Citas')}>Ver cita →</button>
            </article>
            <article className="summary-card">
              <span className="card-icon" aria-hidden="true">◎</span><h2>Meta semanal</h2>
              <strong className="metric">3 de 5 días</strong><p>Completar tu registro de bienestar.</p>
              <progress aria-label="Progreso de la meta semanal" value="3" max="5" />
              <small>60 % de tu meta de ejemplo</small>
            </article>
            <article className="summary-card">
              <span className="card-icon" aria-hidden="true">↗</span><h2>Estado del seguimiento</h2>
              <strong className="metric">En progreso</strong><p>Tu plan de acompañamiento está activo.</p>
              <span className="status-pill">Seguimiento semanal</span>
              <button className="text-button" onClick={() => setSection('Seguimiento')}>Ver seguimiento →</button>
            </article>
          </div>
          <section className="welcome-panel"><div><span className="tag">A TU RITMO</span><h2>Un paso a la vez.</h2><p>Consulta tus citas y conoce tus metas desde el menú. Este prototipo muestra cómo será tu espacio personal.</p></div><span className="welcome-art" aria-hidden="true">✳</span></section>
        </>}
        {section === 'Mi perfil' && <section className="detail-card"><h2>Datos de tu cuenta</h2><dl><dt>Nombre</dt><dd>{profile.nombre}</dd><dt>Correo electrónico</dt><dd>{profile.correo}</dd><dt>Rol</dt><dd>{profile.rol}</dd></dl><p>Estos datos provienen de tu perfil autenticado.</p></section>}
        {section === 'Citas' && <section className="detail-card"><span className="status-pill">Próxima cita · Ejemplo</span><h2>Consulta de nutrición</h2><p>Jueves a las 10:00 · Modalidad en línea</p><p>Dra. Andrea Ruiz</p><small>Esta cita es ilustrativa. La reserva de citas todavía no está habilitada.</small></section>}
        {section === 'Seguimiento' && <section className="detail-card"><span className="status-pill">En progreso · Ejemplo</span><h2>Registro de bienestar</h2><p>Meta semanal: completar tu registro durante 5 días.</p><progress aria-label="Progreso de ejemplo" value="3" max="5" /><p>3 de 5 días · 60 %</p><small>El avance es ilustrativo; todavía no se guardan registros.</small></section>}
        <footer>NURA · Acompañamiento nutricional y psicológico</footer>
      </main>
    </div>
  )
}
