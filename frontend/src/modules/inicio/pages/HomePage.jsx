import { IconPlant2, IconBrain, IconHeartHandshake, IconSun, IconArrowRight, IconArrowLeft } from '@tabler/icons-react'
import '../home.css'

const benefits = [
  { title: 'Alimentación consciente', text: 'Aprende a escuchar a tu cuerpo sin cuentas, sin culpa y sin restricción.', Icon: IconPlant2 },
  { title: 'Mente en calma', text: 'Acompañamiento psicológico humano, cercano y sin juicios.', Icon: IconBrain },
  { title: 'Un equipo contigo', text: 'Nutrición y psicología que se encuentran para acompañar tu bienestar.', Icon: IconHeartHandshake },
  { title: 'A tu propio ritmo', text: 'Pequeños pasos, espacio para escucharte y una relación más amable contigo.', Icon: IconSun },
]

export default function HomePage({ onNavigate, registration = false }) {
  return (
    <div className="nura-home">
      <a className="home-skip" href="#contenido">Ir al contenido</a>
      <header className="home-header">
        <a className="home-brand" href="/" onClick={onNavigate} aria-label="NURA, inicio">
          <span className="home-mark"><IconPlant2 size={29} stroke={1.9} aria-hidden="true" /></span>
          <span>NURA</span>
        </a>
        <nav aria-label="Navegación principal" className="home-nav">
          <a className="home-signin" href="/iniciar-sesion" onClick={onNavigate}>Iniciar sesión</a>
          <a className="home-button" href="/registro" onClick={onNavigate}>Crear cuenta</a>
        </nav>
      </header>

      {registration ? <main id="contenido" className="home-registration">
        <span className="home-mark"><IconPlant2 size={30} aria-hidden="true" /></span>
        <p className="home-eyebrow">TU BIENESTAR EMPIEZA CONTIGO</p>
        <h1>Un espacio para ti,<br />muy pronto.</h1>
        <p>El registro de nuevas cuentas aún no está disponible. Estamos preparando este espacio para acompañarte.</p>
        <a className="home-button" href="/iniciar-sesion" onClick={onNavigate}>Ya tengo acceso <IconArrowRight size={19} aria-hidden="true" /></a>
        <a className="home-back" href="/" onClick={onNavigate}><IconArrowLeft size={17} aria-hidden="true" /> Volver al inicio</a>
      </main> : <main id="contenido" className="home-main">
        <section className="home-intro" aria-labelledby="home-title">
          <span className="home-badge"><IconPlant2 size={19} stroke={1.8} aria-hidden="true" />Bienestar integral · salud no pesocentrista</span>
          <h1 id="home-title">Cuidarte es<br />un acto de<br /><span>amor propio.</span></h1>
          <p className="home-description">NURA es un espacio cálido para tu alimentación consciente y tu salud mental. Sin pesarse, sin contar, sin juzgar. Solo tú, tu cuerpo y un acompañamiento que te escucha.</p>
          <div className="home-actions">
            <a className="home-button home-primary" href="/registro" onClick={onNavigate}>Comienza tu camino <IconArrowRight size={20} aria-hidden="true" /></a>
            <a className="home-discover" href="#acompanamiento">Conoce NURA <span aria-hidden="true">↓</span></a>
          </div>
          <p className="home-note">Tu bienestar, a tu ritmo. Siempre sin juicios.</p>
        </section>

        <section id="acompanamiento" className="home-benefits" aria-label="Nuestra propuesta de acompañamiento">
          {benefits.map(({ title, text, Icon }) => <article key={title} className="home-benefit">
            <span className="home-mark"><Icon size={30} stroke={1.8} aria-hidden="true" /></span>
            <h2>{title}</h2><p>{text}</p>
          </article>)}
          <p className="home-benefits-note">Una mirada integral. Una forma más amable de cuidarte.</p>
        </section>
      </main>}

      <footer className="home-footer"><span>NURA · Nutrir mente y cuerpo</span><span>Acompañamiento humano, bienestar compartido.</span></footer>
    </div>
  )
}
