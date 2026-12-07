export default function LegalLinks({ onNavigate }) {
  return <nav className="legal-links" aria-label="Información legal">
    <a href="/privacidad" onClick={onNavigate}>Política de privacidad</a>
    <a href="/condiciones" onClick={onNavigate}>Condiciones del servicio</a>
  </nav>
}
