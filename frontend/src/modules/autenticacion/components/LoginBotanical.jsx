import './loginBotanical.css'

const ilustracion = '/brand/flor-de-higo-rama.png'

export default function LoginBotanical({ compact = false }) {
  if (compact) return <div className="login-botanical-mobile" aria-hidden="true">
    <img src={ilustracion} alt="" width="1024" height="1536" decoding="async" />
  </div>

  return <div className="login-botanical" aria-hidden="true">
    {['left', 'top-left', 'top-right'].map(corner => <div key={corner} className={'login-sprig login-sprig--' + corner}>
      <img src={ilustracion} alt="" width="1024" height="1536" decoding="async" />
    </div>)}
  </div>
}
