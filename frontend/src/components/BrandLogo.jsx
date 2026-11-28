export default function BrandLogo({ className = '', decorative = false }) {
  return <img className={'brand-logo ' + className} src="/brand/flor-de-higo-logo.png"
    alt={decorative ? '' : 'Flor de higo — Florece desde tu interior'}
    width="2000" height="2261" decoding="async" />
}
