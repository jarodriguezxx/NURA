import { useEffect, useRef, useState } from 'react'
import { IconBell, IconBrandGoogle, IconCheck, IconHeart, IconLeaf, IconLock, IconMail, IconPencil, IconShieldCheck, IconTarget, IconTrash, IconUser, IconX } from '@tabler/icons-react'
import './profile.css'
import { normalizarTelefono, telefonoValido, formatTelefono, TELEFONO_MENSAJE } from '../../../services/telefono.js'
import ProfileAvatar from '../../autenticacion/components/ProfileAvatar.jsx'
import ProfileAboutFields from '../../autenticacion/components/ProfileAboutFields.jsx'
import PasswordChange from '../../autenticacion/components/PasswordChange.jsx'
import AccountDelete from '../../autenticacion/components/AccountDelete.jsx'
import GoogleAccountLink from '../../autenticacion/components/GoogleAccountLink.jsx'

const suggestedGoals = ['Comer con más calma', 'Cuidar mi descanso', 'Conocer mis emociones']

export default function PatientProfile({ account, details, onSave, token, onAccountDeleted }) {
  const [draft, setDraft] = useState(null)
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')
  const [alerta, setAlerta] = useState('')
  const [avatars, setAvatars] = useState(null)
  const [alerts, setAlerts] = useState({ diario: true, citas: true, cohorte: true, comunidad: false, cursos: false })
  const [alertaFrecuencia, setAlertaFrecuencia] = useState('Resumen diario')
  const nameInput = useRef(null)
  const editing = draft !== null
  const shownName = (draft?.nombre || details.nombre).trim() || account.nombre
  const alias = editing ? draft.pseudonym : details.pseudonym
  const usesAlias = editing ? draft.usePseudonym : details.usePseudonym
  const about = {
    ocupacion: editing ? draft.ocupacion : details.ocupacion || '',
    descripcion: editing ? draft.descripcion : details.descripcion || '',
  }
  const sinContrasena = Boolean(account.creada_con_google)

  useEffect(() => {
    if (editing) nameInput.current?.focus()
  }, [editing])

  function edit() {
    setDraft({ nombre: details.nombre, pseudonym: details.pseudonym, usePseudonym: details.usePseudonym, goalsText: details.goals.join('\n'), ocupacion: details.ocupacion || '', descripcion: details.descripcion || '', telefono: details.telefono || '' })
    setErrors({})
    setNotice('')
    setAlerta('')
  }

  function change(field, value) {
    setDraft(previous => ({ ...previous, [field]: value }))
    setErrors(previous => ({ ...previous, [field]: undefined }))
  }

  function cancel() {
    setDraft(null)
    setErrors({})
    setNotice('Los cambios sin guardar se descartaron.')
    setAlerta('')
  }

  function addGoal(goal) {
    const goals = draft.goalsText.split('\n').map(value => value.trim()).filter(Boolean)
    if (goals.includes(goal)) change('goalsText', goals.filter(value => value !== goal).join('\n'))
    else if (goals.length < 5) change('goalsText', [...goals, goal].join('\n'))
    else setErrors(previous => ({ ...previous, goalsText: 'Elige hasta cinco metas para empezar.' }))
  }

  function submit(event) {
    event.preventDefault()
    const nombre = draft.nombre.trim().replace(/\s+/g, ' ')
    const pseudonym = draft.pseudonym.trim()
    const goals = [...new Set(draft.goalsText.split('\n').map(goal => goal.trim()).filter(Boolean))]
    const ocupacion = draft.ocupacion.trim()
    const descripcion = draft.descripcion.trim()
    const telefono = draft.telefono.trim()
    const nextErrors = {}
    if (nombre.length < 2 || nombre.length > 100) nextErrors.nombre = 'Escribe un nombre de entre 2 y 100 caracteres.'
    if (pseudonym && (pseudonym.length < 2 || pseudonym.length > 32)) nextErrors.pseudonym = 'Usa entre 2 y 32 caracteres para tu pseudónimo.'
    if (goals.length > 5 || goals.some(goal => goal.length > 120)) nextErrors.goalsText = 'Escribe hasta cinco metas de máximo 120 caracteres cada una.'
    if (telefono && !telefonoValido(telefono)) nextErrors.telefono = TELEFONO_MENSAJE
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      if (nextErrors.nombre) nameInput.current?.focus()
      else document.getElementById(nextErrors.pseudonym ? 'patient-alias' : nextErrors.telefono ? 'patient-telefono' : 'patient-goals')?.focus()
      return
    }
    Promise.resolve(
      onSave({ nombre, pseudonym, goals, usePseudonym: draft.usePseudonym, ocupacion, descripcion, telefono: normalizarTelefono(telefono) }),
    ).then(() => {
      setDraft(null)
      setNotice('Tu perfil se actualizó.')
      setAlerta('')
    }).catch(failure => {
      setNotice('')
      setAlerta(failure?.message || 'No se pudo guardar tu perfil en este momento. Intenta de nuevo.')
    })
  }

  function cambiarFoto(tieneAvatar) {
    setAvatars(prev => ({ ...prev, tieneAvatar: Boolean(tieneAvatar) }))
  }

  const shownAvatar = avatars?.tieneAvatar ?? Boolean(account.tiene_avatar)

  return <div className="patient-profile">
    {notice && <div role="status" className="profile-notice"><IconCheck size={19} aria-hidden="true" /><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Cerrar aviso"><IconX size={18} /></button></div>}
    {alerta && <div role="alert" className="profile-notice profile-notice-alert"><IconX size={19} aria-hidden="true" /><span>{alerta}</span><button onClick={() => setAlerta('')} aria-label="Cerrar aviso"><IconX size={18} /></button></div>}
    <form onSubmit={submit} noValidate>
      <div className="profile-columns">
        <aside className="profile-card profile-identity" aria-label="Resumen de mi perfil">
          <ProfileAvatar token={token} nombre={shownName} hasAvatar={shownAvatar} actions={editing} onChanged={cambiarFoto} />
          <h2>{shownName}</h2>
          <span className="profile-role">{account.rol}</span>
          <p className="profile-email"><IconMail size={17} aria-hidden="true" />{account.correo}</p>
          <div className="profile-identity-divider" />
          <IconLeaf size={27} stroke={1.4} className="profile-leaf" aria-hidden="true" />
          <p className="profile-identity-message">Tu bienestar tiene su propio ritmo.</p>
          <p className="profile-muted">Este es tu espacio para conocerte, elegir tus metas y avanzar con calma.</p>
          {!editing ? <button type="button" className="profile-primary" onClick={edit}><IconPencil size={18} aria-hidden="true" />Editar perfil</button> : <span className="profile-editing-label"><IconPencil size={16} aria-hidden="true" />Editando tu perfil</span>}
        </aside>

        <div className="profile-sections">
          <section className="profile-card" aria-labelledby="profile-personal-title">
            <div className="profile-section-heading"><span className="profile-section-icon"><IconUser size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">SOBRE TI</span><h2 id="profile-personal-title">Tus datos personales</h2></div></div>
            {editing ? <div className="profile-fields">
              <div><label htmlFor="patient-name">Nombre completo</label><input ref={nameInput} id="patient-name" autoComplete="name" maxLength={100} value={draft.nombre} onChange={event => change('nombre', event.target.value)} aria-invalid={Boolean(errors.nombre)} aria-describedby={errors.nombre ? 'patient-name-error' : undefined} />{errors.nombre && <p id="patient-name-error" className="profile-error">{errors.nombre}</p>}</div>
              <div><label htmlFor="patient-email">Correo electrónico</label><input id="patient-email" type="email" value={account.correo} readOnly aria-describedby="patient-email-help" /><p id="patient-email-help" className="profile-field-help">Este es tu correo de acceso. Su edición estará disponible más adelante.</p></div>
              <div><label htmlFor="patient-telefono">Teléfono celular <span className="profile-optional">(opcional)</span></label><input id="patient-telefono" type="tel" autoComplete="tel" maxLength={20} placeholder="Por ejemplo: 81-1234-5678" value={draft.telefono} onChange={event => change('telefono', event.target.value)} aria-invalid={Boolean(errors.telefono)} aria-describedby={errors.telefono ? 'patient-telefono-error' : 'patient-telefono-help'} />{errors.telefono ? <p id="patient-telefono-error" className="profile-error">{errors.telefono}</p> : <p id="patient-telefono-help" className="profile-field-help">Solo con el fin de contactarte por tus citas.</p>}</div>
            </div> : <dl className="profile-data"><div><dt>Nombre completo</dt><dd>{details.nombre}</dd></div><div><dt>Correo electrónico</dt><dd>{account.correo}</dd></div><div><dt>Teléfono celular</dt><dd>{formatTelefono(details.telefono) || 'Sin agregar todavía.'}</dd></div></dl>}
            <ProfileAboutFields id="patient" values={about} change={change} editing={editing} errors={errors} />
            <p className="profile-account-note"><IconLock size={15} aria-hidden="true" />Tu rol y tu correo de acceso se mantienen sin cambios.</p>
          </section>

          <section className="profile-card" aria-labelledby="profile-goals-title">
            <div className="profile-section-heading"><span className="profile-section-icon"><IconTarget size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">A TU RITMO</span><h2 id="profile-goals-title">Mis metas de bienestar</h2></div></div>
            <p className="profile-muted">Pequeños pasos que tienen sentido para ti, sin exigencias ni comparaciones.</p>
            {editing ? <>
              <div className="profile-goal-suggestions" aria-label="Ideas para tus metas">{suggestedGoals.map(goal => <button key={goal} type="button" aria-pressed={draft.goalsText.split('\n').map(value => value.trim()).includes(goal)} onClick={() => addGoal(goal)}>{goal}</button>)}</div>
              <label className="profile-label" htmlFor="patient-goals">Tus metas</label>
              <textarea id="patient-goals" rows={4} maxLength={650} placeholder="Por ejemplo: dedicar un momento del día a escuchar cómo me siento." value={draft.goalsText} onChange={event => change('goalsText', event.target.value)} aria-invalid={Boolean(errors.goalsText)} aria-describedby={errors.goalsText ? 'patient-goals-error' : 'patient-goals-help'} />
              {errors.goalsText ? <p id="patient-goals-error" className="profile-error">{errors.goalsText}</p> : <p id="patient-goals-help" className="profile-field-help">Hasta cinco metas, una por línea. También puedes dejarlas para después.</p>}
            </> : details.goals.length ? <ul className="profile-goals-list">{details.goals.map(goal => <li key={goal}><IconCheck size={18} aria-hidden="true" /><span>{goal}</span></li>)}</ul> : <div className="profile-empty-goals"><IconHeart size={22} stroke={1.5} aria-hidden="true" /><div><strong>No necesitas tener todo definido.</strong><p>Cuando quieras, edita tu perfil y añade una meta para comenzar.</p></div></div>}
          </section>

          <section className="profile-card" aria-labelledby="profile-privacy-title">
            <div className="profile-section-heading"><span className="profile-section-icon"><IconShieldCheck size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">TU ESPACIO</span><h2 id="profile-privacy-title">Privacidad y pseudónimo</h2></div></div>
            {editing ? <>
              <label htmlFor="patient-use-alias" className="profile-privacy-option"><input id="patient-use-alias" type="checkbox" checked={draft.usePseudonym} onChange={event => change('usePseudonym', event.target.checked)} /><span><strong>Usar un pseudónimo en la comunidad</strong><small>Una forma de elegir cómo quieres presentarte.</small></span></label>
              <label className="profile-label" htmlFor="patient-alias">Pseudónimo <span className="profile-optional">(opcional)</span></label>
              <input id="patient-alias" type="text" maxLength={32} placeholder="Elige un nombre con el que te sientas a gusto" value={draft.pseudonym} onChange={event => change('pseudonym', event.target.value)} aria-invalid={Boolean(errors.pseudonym)} aria-describedby={errors.pseudonym ? 'patient-alias-error' : undefined} />
              {errors.pseudonym && <p id="patient-alias-error" className="profile-error">{errors.pseudonym}</p>}
            </> : <p className="profile-muted">{details.usePseudonym ? 'Prefieres presentarte con un pseudónimo en la comunidad.' : 'Prefieres presentarte con tu nombre en la comunidad.'}</p>}
            <div className="profile-preview"><span className="profile-preview-avatar" aria-hidden="true"><IconUser size={22} stroke={1.5} /></span><div><small>Vista previa de tu nombre en comunidad</small><strong>{usesAlias ? alias.trim() || 'Pseudónimo sin definir' : shownName}</strong></div></div>

          </section>

          {editing && <div className="profile-save-bar"><p>Guarda lo que te haga sentir a gusto.</p><div><button type="button" className="profile-secondary" onClick={cancel}>Cancelar</button><button className="profile-primary" type="submit"><IconCheck size={18} aria-hidden="true" />Guardar cambios</button></div></div>}

          {!editing && <>
          <section className="profile-card" aria-labelledby="profile-accounts-title">
            <div className="profile-section-heading"><span className="profile-section-icon"><IconBrandGoogle size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">TUS CONEXIONES</span><h2 id="profile-accounts-title">Cuentas conectadas</h2></div></div>
            <p className="profile-muted">Conecta Google para entrar con el mismo correo de tu cuenta NURA.</p>
            <div className="profile-linked-accounts">
              <GoogleAccountLink token={token} email={account.correo} />
              <div className="profile-linked-account">
                <span className="profile-linked-logo" aria-hidden="true"><IconMail size={19} /></span>
                <div><strong>Correo y calendario</strong><small>Sincronizar tus citas con tu calendario personal.</small></div>
                <span className="profile-linked-status">Próximamente</span>
              </div>
            </div>
          </section>

          {!sinContrasena && <section className="profile-card" aria-labelledby="profile-password-title">
            <div className="profile-section-heading"><span className="profile-section-icon"><IconLock size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">TU SEGURIDAD</span><h2 id="profile-password-title">Tu contraseña</h2></div></div>
            <PasswordChange token={token} />
          </section>}

          <section className="profile-card" aria-labelledby="profile-notifications-title">
            <div className="profile-section-heading"><span className="profile-section-icon"><IconBell size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">A TU RITMO</span><h2 id="profile-notifications-title">Notificaciones y preferencias</h2></div></div>
            <p className="profile-muted">Acompañamientos amables para que nada se te pierda. Tú eliges cuántos y cada cuándo.</p>
            <div className="profile-alert-list">
              {[
                ['diario', 'Recordatorio amable para mi diario', 'Un empujoncito para registrar un momento del día, si lo quieres.'],
                ['citas', 'Avisos de mis próximas citas', 'Recordar el día y una hora antes de cada consulta.'],
                ['cohorte', 'Novedades de mi cohorte y eventos', 'Talleres, pláticas y encuentros del programa.'],
                ['comunidad', 'Mensajes de la comunidad', 'Respuestas a tus publicaciones o comentarios en el muro.'],
                ['cursos', 'Lecciones de mi curso', 'Un aviso cuando se libere una nueva lección.'],
              ].map(([clave, titulo, descripcion]) => (
                <label key={clave} htmlFor={'patient-alert-' + clave} className="profile-privacy-option">
                  <input id={'patient-alert-' + clave} type="checkbox" checked={alerts[clave]} onChange={event => setAlerts(previous => ({ ...previous, [clave]: event.target.checked }))} />
                  <span><strong>{titulo}</strong><small>{descripcion}</small></span>
                </label>
              ))}
            </div>
            <label className="profile-label" htmlFor="patient-alerts-frequency">¿Cada cuándo quieres enterarte?</label>
            <select id="patient-alerts-frequency" value={alertaFrecuencia} onChange={event => setAlertaFrecuencia(event.target.value)}>
              <option>Inmediato</option>
              <option>Resumen diario</option>
              <option>Resumen semanal</option>
            </select>

          </section>

          <section className="profile-card" aria-labelledby="profile-delete-title">
            <div className="profile-section-heading"><span className="profile-section-icon profile-danger-icon"><IconTrash size={21} stroke={1.5} aria-hidden="true" /></span><div><span className="profile-eyebrow">TUS DECISIONES</span><h2 id="profile-delete-title">Cerrar tu cuenta</h2></div></div>
            <AccountDelete token={token} account={account} onDeleted={onAccountDeleted} />
          </section>
          </>}
        </div>
      </div>
    </form>

  </div>
}
