import BrandLogo from '../../../components/BrandLogo.jsx'
import { legalContact, legalDocuments } from './legalContent.js'
import '../legal.css'

export default function LegalPage({ path, onNavigate }) {
  const document = legalDocuments[path]
  return <div className="legal-page">
    <header className="legal-header">
      <a className="legal-brand" href="/" onClick={onNavigate} aria-label="Flor de higo, inicio">
        <BrandLogo decorative /><span>Flor de higo<small>Florece desde tu interior</small></span>
      </a>
      <a href="/" onClick={onNavigate}>Volver al inicio</a>
    </header>
    <main id="main-content" tabIndex={-1} className="legal-main">
      <article>
        <header className="legal-intro">
          <p className="legal-eyebrow">Información del servicio</p>
          <h1 tabIndex={-1}>{document.title}</h1>
          <p className="legal-date">Última actualización: <time dateTime="2026-12-03">3 de diciembre de 2026</time></p>
          <p>{document.intro}</p>
        </header>
        <div className="legal-layout">
          <nav className="legal-index" aria-label="Contenido de esta página">
            <h2>En esta página</h2>
            <ol>{document.sections.map(section => <li key={section.id}><a href={'#' + section.id}>{section.title.replace(/^\d+\. /, '')}</a></li>)}</ol>
          </nav>
          <div className="legal-content">
            {document.sections.map(section => <section key={section.id} id={section.id} aria-labelledby={section.id + '-title'}>
              <h2 id={section.id + '-title'}>{section.title}</h2>
              {section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </section>)}
            <aside className="legal-contact" aria-label="Contacto de la responsable">
              <h2>Contacto</h2>
              <p>{legalContact.name} · Flor de higo</p>
              <p><a href={'mailto:' + legalContact.email}>{legalContact.email}</a></p>
              <p><a href={legalContact.map} target="_blank" rel="noopener noreferrer">Ver ubicación de contacto en Google Maps (abre otra pestaña)</a></p>
              <p className="legal-location">Ubicación proporcionada: {legalContact.coordinates}.</p>
            </aside>
          </div>
        </div>
      </article>
    </main>
    <footer className="legal-footer">
      <span>Flor de higo · Florece desde tu interior</span>
      <nav aria-label="Información legal">
        <a href="/privacidad" onClick={onNavigate} aria-current={path === '/privacidad' ? 'page' : undefined}>Privacidad</a>
        <a href="/condiciones" onClick={onNavigate} aria-current={path === '/condiciones' ? 'page' : undefined}>Condiciones del servicio</a>
      </nav>
    </footer>
  </div>
}
