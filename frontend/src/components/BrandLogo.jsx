export default function BrandLogo({ className = '', decorative = false }) {
  return <img className={'brand-logo ' + className} src="/brand/nura-logo.png"
    alt={decorative ? '' : 'NURA: alimentación, nutrición y salud mental'}
    width="1408" height="768" decoding="async" />
}
