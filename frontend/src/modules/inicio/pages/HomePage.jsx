import LegalLinks from '../../../components/LegalLinks.jsx'
import { useEffect, useRef, useState } from 'react'
import HomeReviews from './HomeReviews.jsx'
import BrandLogo from '../../../components/BrandLogo.jsx'
import { IconArrowDown, IconArrowRight, IconChevronLeft, IconChevronRight, IconClock, IconHeartHandshake, IconMenu2, IconPhone, IconPlant2, IconSparkles, IconX } from '@tabler/icons-react'
import '../home.css'

const activities = [
  {
    kind: 'Curso',
    title: 'Alimentación consciente',
    text: 'Conoce tus señales de hambre y saciedad con ejercicios para el día a día.',
    image: 'breakfast'
  },
  {
    kind: 'Taller',
    title: 'Cocina y bienestar',
    text: 'Explora ideas sencillas para disfrutar y preparar tus comidas a tu ritmo.',
    image: 'kitchen'
  },
  {
    kind: 'Taller',
    title: 'Diario y hábitos',
    text: 'Reflexiona sobre tu alimentación y tus emociones con actividades guiadas.',
    image: 'journal'
  }
]

const gallery = [
  { name: 'Consulta nutricional', photo: 'consultation', alt: 'Una nutrióloga conversa con una paciente frente a un cuaderno abierto.' },
  { name: 'Taller de cocina', photo: 'workshop', alt: 'Participantes de un taller preparan alimentos frescos alrededor de una mesa.' },
  { name: 'Diario personal', photo: 'diary', alt: 'Un diario abierto con una pluma y una taza de té.' }
]

function HomeGallery() {
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const { photo, alt } = gallery[active]
  const count = gallery.length
  const rotating = playing && !hovered && !focused

  useEffect(() => {
    if (!rotating) return
    const timer = window.setTimeout(() => setActive((index) => (index + 1) % count), 3000)
    return () => window.clearTimeout(timer)
  }, [active, count, rotating])

  function move(step) {
    setActive((index) => (index + step + count) % count)
  }

  return (
    <section id="explorar" className="home-section home-gallery" aria-labelledby="home-explore-title"
      aria-roledescription="carrusel" onFocus={() => setFocused(true)} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}>
      <h2 id="home-explore-title">Explora Flor de higo</h2>
      <div id="home-highlight-content" aria-live={rotating ? 'off' : 'polite'}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}>
        <button type="button" className="home-gallery-image-button"
          aria-label={`${alt} ${playing ? 'Pausar carrusel' : 'Reanudar carrusel'}`}
          onClick={() => {
            setFocused(false)
            setPlaying((value) => !value)
          }}>
          <span className={`home-gallery-photo home-gallery-${photo}`} aria-hidden="true" />
        </button>
      </div>
      <div className="home-highlight-controls">
        <button type="button" aria-label="Anterior" aria-controls="home-highlight-content" onClick={() => move(-1)}>
          <IconChevronLeft size={20} aria-hidden="true" />
        </button>
        <div className="home-highlight-dots" role="group" aria-label="Secciones del carrusel">
          {gallery.map(({ name: label }, index) => (
            <button type="button" key={label} aria-label={label} aria-current={index === active ? 'true' : undefined}
              aria-controls="home-highlight-content" onClick={() => setActive(index)} />
          ))}
        </div>
        <button type="button" aria-label="Siguiente" aria-controls="home-highlight-content" onClick={() => move(1)}>
          <IconChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}

export default function HomePage({ onNavigate }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)

  useEffect(() => {
    if (!menuOpen) return
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
    }
    const desktop = window.matchMedia('(min-width: 901px)')
    const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false) }
    document.addEventListener('keydown', closeOnEscape)
    desktop.addEventListener('change', closeOnDesktop)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      desktop.removeEventListener('change', closeOnDesktop)
    }
  }, [menuOpen])

  return (
    <div className="nura-home">
      <header className="home-header home-shell">
        <a className="home-brand" href="/" onClick={onNavigate} aria-label="Flor de higo, inicio">
          <BrandLogo className="home-brand-logo" decorative />
          <span>Flor de higo<small>Florece desde tu interior</small></span>
        </a>
        <button ref={menuButton} type="button" className="home-menu-toggle"
          aria-expanded={menuOpen} aria-controls="home-navigation"
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <IconX size={22} aria-hidden="true" /> : <IconMenu2 size={22} aria-hidden="true" />}
          <span>Menú</span>
        </button>
        <div id="home-navigation" className={`home-menu${menuOpen ? ' is-open' : ''}`}
          onClick={(event) => { if (event.target.closest('a')) setMenuOpen(false) }}>
        <nav aria-label="Secciones de la portada" className="home-nav">
          <a href="#actividades">Cursos y talleres</a>
          <a href="#nutriologa">Nutrición</a>
          <a href="#nosotros">Conócenos</a>
          <a href="#resenas">Reseñas</a>
          <a href="#contacto">Contáctanos</a>
        </nav>
        <div className="home-account">
          <a className="home-button home-button-outline" href="/iniciar-sesion" onClick={onNavigate}>Iniciar sesión</a>
          <a className="home-button" href="/registro" onClick={onNavigate}>Crear cuenta</a>
        </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="home-main home-shell">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-intro">
            <span className="home-kicker"><IconPlant2 size={17} aria-hidden="true" /> Bienestar integral</span>
            <h1 id="home-title" tabIndex={-1}>Bienestar para<br /><em>tu día a día.</em></h1>
            <p>Flor de higo reúne acompañamiento nutricional, bienestar emocional y actividades para que construyas una relación más amable con tu alimentación.</p>
            <div className="home-actions">
              <a className="home-button" href="/registro" onClick={onNavigate}>
                Comienza tu camino <IconArrowRight size={17} aria-hidden="true" />
              </a>
              <a className="home-text-link" href="#explorar">
                Explora Flor de higo <IconArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
          <img className="home-hero-image" src="/home/bienestar.webp" width="1536" height="1024"
            alt="Ensalada, una taza de té y un cuaderno sobre una mesa iluminada por el sol" fetchPriority="high" />
        </section>

        <HomeGallery />

        <section id="actividades" className="home-section" aria-labelledby="home-activities-title">
          <p className="home-kicker">Aprende a tu ritmo</p>
          <h2 id="home-activities-title">Cursos y talleres</h2>
          <p className="home-section-copy">Conoce algunos temas que encontrarás en las actividades de Flor de higo.</p>
          <div className="home-activities">
            {activities.map(({ kind, title, text, image }) => (
              <article className="home-activity" key={title}>
                <div className={`home-activity-image home-activity-${image}`} aria-hidden="true" />
                <div className="home-activity-copy">
                  <span className="home-tag">{kind}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="nutriologa" className="home-section home-nutrition" aria-labelledby="home-nutrition-title">
          <div>
            <p className="home-kicker">Acompañamiento profesional</p>
            <h2 id="home-nutrition-title">Conoce a tu nutrióloga</h2>
            <p className="home-section-copy">En consulta, tu nutrióloga escucha tu historia, tus hábitos y tus objetivos. Juntas pueden acordar pasos que tengan sentido para tu día a día.</p>
            <a className="home-text-link" href="/iniciar-sesion" onClick={onNavigate}>
              Entra para consultar tu agenda <IconArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
          <ul className="home-nutrition-list">
            <li><IconHeartHandshake size={23} aria-hidden="true" /> Escucha y atención personalizada</li>
            <li><IconPlant2 size={23} aria-hidden="true" /> Alimentación consciente</li>
            <li><IconSparkles size={23} aria-hidden="true" /> Seguimiento a tu ritmo</li>
          </ul>
        </section>

        <section id="nosotros" className="home-section" aria-labelledby="home-about-title">
          <p className="home-kicker">Conócenos</p>
          <h2 id="home-about-title">Nuestra esencia</h2>
          <div className="home-values">
            <article>
              <IconHeartHandshake size={26} aria-hidden="true" />
              <h3>Misión</h3>
              <p>Acompañar a las personas a cultivar una relación consciente y amable con su alimentación y su bienestar emocional.</p>
            </article>
            <article>
              <IconPlant2 size={26} aria-hidden="true" />
              <h3>Visión</h3>
              <p>Construir una comunidad donde cuidar la salud sea accesible, cercano y respetuoso de la historia de cada persona.</p>
            </article>
          </div>
        </section>

        <HomeReviews />

        <section id="contacto" className="home-section home-contact" aria-labelledby="home-contact-title">
          <div className="home-contact-intro">
            <div className="home-brand home-contact-brand">
              <BrandLogo className="home-brand-logo" decorative />
              <span>Flor de higo<small>Florece desde tu interior</small></span>
            </div>
            <h3>¿En qué podemos ayudarte?</h3>
            <ul>
              <li>Disponibilidad y modalidades de consulta</li>
              <li>Fechas, costos e inscripción a cursos y talleres</li>
              <li>Acceso a tu cuenta y uso de la plataforma</li>
            </ul>
            <a href="#home-title" className="home-contact-back">
              Volver al inicio <IconArrowDown size={16} className="home-up" aria-hidden="true" />
            </a>
          </div>

          <div className="home-contact-details">
            <h2 id="home-contact-title">Contáctanos</h2>
            <a href="tel:+523111380611" className="home-contact-phone" aria-label="Llamar al 311 138 0611">
              <span className="home-contact-phone-icon"><IconPhone size={26} aria-hidden="true" /></span>
              <span><small>Teléfono</small><strong>311 138 0611</strong></span>
            </a>
            <div className="home-contact-hours">
              <IconClock size={22} aria-hidden="true" />
              <div>
                <h3>Horario de atención</h3>
                <p>Lunes a viernes, de 9:00 a 18:00.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="home-landing-footer">
        <div className="home-shell">
          <span><strong>Flor de higo</strong> · Florece desde tu interior</span>
          <LegalLinks onNavigate={onNavigate} />
          <nav className="home-actions" aria-label="Enlaces del pie de página">
            <a href="#contacto" className="home-text-link">Contáctanos</a>
            <a href="#home-title" className="home-text-link">Volver al inicio <IconArrowDown size={15} className="home-up" aria-hidden="true" /></a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
