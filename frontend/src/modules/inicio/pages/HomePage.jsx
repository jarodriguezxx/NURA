import { useEffect, useState } from 'react'
import BrandLogo from '../../../components/BrandLogo.jsx'
import { IconArrowDown, IconArrowRight, IconChevronLeft, IconChevronRight, IconHeartHandshake, IconPlant2, IconQuote, IconSparkles } from '@tabler/icons-react'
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

const reviewExamples = [
  { topic: 'Consulta nutricional', quote: 'Me sentí escuchada y salí con ideas que puedo adaptar a mi rutina.' },
  { topic: 'Cursos y talleres', quote: 'Me gustó aprender con ejercicios sencillos que pude hacer en casa.' },
  { topic: 'Mi diario', quote: 'Escribir cómo me sentía me ayudó a reconocer mis hábitos con más calma.' }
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
      <h2 id="home-explore-title">Explora NURA</h2>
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

function ReviewPreview() {
  const [preview, setPreview] = useState(null)

  function showPreview(event) {
    event.preventDefault()
    const form = event.currentTarget
    const comment = form.elements.namedItem('comment')
    const quote = comment.value.trim()
    if (quote.length < 10) {
      comment.setCustomValidity('Escribe un comentario de al menos 10 caracteres.')
      comment.reportValidity()
      return
    }
    setPreview({ topic: new FormData(form).get('topic'), quote })
  }

  return (
    <details className="home-review-write">
      <summary className="home-button">Escribir una reseña</summary>
      <form className="home-review-form" onSubmit={showPreview}>
        <p id="home-review-help">Vista previa. Tu reseña se muestra aquí mientras tengas abierta la página.</p>
        <label htmlFor="home-review-topic">¿Sobre qué quieres opinar?</label>
        <select id="home-review-topic" name="topic">
          <option>Experiencia general</option>
          {reviewExamples.map(({ topic }) => <option key={topic}>{topic}</option>)}
        </select>
        <label htmlFor="home-review-comment">Tu comentario</label>
        <textarea id="home-review-comment" name="comment" rows={4} minLength={10} maxLength={500}
          aria-describedby="home-review-help" required placeholder="Cuéntanos cómo fue tu experiencia."
          onInput={(event) => event.currentTarget.setCustomValidity('')} />
        <button className="home-button" type="submit">Ver vista previa</button>
      </form>
      {preview && (
        <figure className="home-review-card home-review-preview" role="status">
          <blockquote><p>«{preview.quote}»</p></blockquote>
          <figcaption>{preview.topic} <span>· Tu vista previa</span></figcaption>
        </figure>
      )}
    </details>
  )
}

export default function HomePage({ onNavigate }) {
  return (
    <div className="nura-home">
      <header className="home-header home-shell">
        <a className="home-brand" href="/" onClick={onNavigate} aria-label="NURA, inicio">
          <BrandLogo className="home-brand-logo" decorative />
          <span>NURA<small>Nutrir mente y cuerpo</small></span>
        </a>
        <nav aria-label="Secciones de la portada" className="home-nav">
          <a href="#actividades">Cursos y talleres</a>
          <a href="#nutriologa">Nutrición</a>
          <a href="#nosotros">Conócenos</a>
          <a href="#resenas">Reseñas</a>
        </nav>
        <div className="home-account">
          <a className="home-button home-button-outline" href="/iniciar-sesion" onClick={onNavigate}>Iniciar sesión</a>
          <a className="home-button" href="/registro" onClick={onNavigate}>Crear cuenta</a>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="home-main home-shell">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-intro">
            <span className="home-kicker"><IconPlant2 size={17} aria-hidden="true" /> Bienestar integral</span>
            <h1 id="home-title" tabIndex={-1}>Bienestar para<br /><em>tu día a día.</em></h1>
            <p>NURA reúne acompañamiento nutricional, bienestar emocional y actividades para que construyas una relación más amable con tu alimentación.</p>
            <div className="home-actions">
              <a className="home-button" href="/registro" onClick={onNavigate}>
                Comienza tu camino <IconArrowRight size={17} aria-hidden="true" />
              </a>
              <a className="home-text-link" href="#explorar">
                Explora NURA <IconArrowDown size={16} aria-hidden="true" />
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
          <p className="home-section-copy">Conoce algunos temas que encontrarás en las actividades de NURA.</p>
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

        <section id="resenas" className="home-section home-reviews" aria-labelledby="home-reviews-title">
          <p className="home-kicker">Experiencias de la comunidad</p>
          <h2 id="home-reviews-title">Reseñas</h2>
          <p className="home-section-copy">Vista previa con ejemplos ficticios. Aquí se mostrarán las reseñas aprobadas por el equipo de NURA.</p>
          <div className="home-review-grid">
            {reviewExamples.map(({ topic, quote }) => (
              <figure key={topic} className="home-review-card">
                <IconQuote size={27} stroke={1.6} aria-hidden="true" />
                <blockquote><p>«{quote}»</p></blockquote>
                <figcaption>{topic} <span>· Ejemplo</span></figcaption>
              </figure>
            ))}
          </div>
          <ReviewPreview />
        </section>
      </main>

      <footer className="home-landing-footer">
        <div className="home-shell">
          <span><strong>NURA</strong> · Nutrir mente y cuerpo</span>
          <a href="#home-title" className="home-text-link">Volver al inicio <IconArrowDown size={15} className="home-up" aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  )
}
