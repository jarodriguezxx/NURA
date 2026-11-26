import { useCallback, useEffect, useState } from 'react'
import {
  IconArrowRight,
  IconCalendarEvent,
  IconClock,
  IconFolders,
  IconHome2,
  IconSchool,
  IconSparkles,
  IconShieldCheck,
  IconUser,
} from '@tabler/icons-react'
import GoogleAccountLink from '../../autenticacion/components/GoogleAccountLink.jsx'
import ProfileAvatar from '../../autenticacion/components/ProfileAvatar.jsx'
import PasswordChange from '../../autenticacion/components/PasswordChange.jsx'
import { updateSpecialistProfile } from '../../../services/perfil.js'
import { normalizarTelefono, telefonoValido, formatTelefono, TELEFONO_MENSAJE } from '../../../services/telefono.js'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import ProfessionalAgenda from '../agenda/ProfessionalAgenda.jsx'
import PatientsSection from '../expediente/PatientsSection.jsx'
import { useUnsavedChanges } from '../../../components/UnsavedChanges.jsx'
import { readDashboardSection, writeDashboardSection, replaceDashboardSection } from '../../../services/dashboardSection.js'
import TalleresAdmin from '../talleres/TalleresAdmin.jsx'
import ComunidadProfesional from '../gestion/ComunidadProfesional.jsx'
import CalendarioProfesional from '../inicio/CalendarioProfesional.jsx'
import { fetchWorkshops } from '../../../services/talleres.js'
import ForumNotifications from '../../../components/comunidad/ForumNotifications.jsx'
import { agendaZone, listAppointments } from '../../../services/agenda.js'
import ChatAssistant from '../../chatbot/ChatAssistant.jsx'
import './professionalDarkMode.css'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda y Citas', icon: IconCalendarEvent },
  { name: 'Pacientes', icon: IconFolders },
  { name: 'Actividades', icon: IconSchool },
  { name: 'Comunidad', icon: IconShieldCheck },
  { name: 'Asistente', icon: IconSparkles },
  { name: 'Perfil', icon: IconUser },
]
const sectionNames = sections.map(item => item.name)

const eyebrowClass = 'text-xs font-semibold tracking-[0.11em] text-[#617223]'
const cardClass = 'rounded-[26px] border border-[#ECE4E7] bg-white p-6'
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-[#ECEFDF] text-[#617223]'
const cardTitleClass = 'mt-5 font-serif text-[19px] font-bold leading-[1.25] text-[#40373C]'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-semibold text-[#581E4B] hover:underline'
const demoNoteClass = 'mt-5 text-[11px] leading-relaxed text-[#766C72]'
const footerClass = 'mt-7 text-center text-xs text-[#796B77]'
const noteLabelClass = 'text-[10px] font-semibold tracking-[0.12em] text-[#617223]'

export default function ProfessionalDashboard({ profile, onLogout, token }) {
  const { requestLeave } = useUnsavedChanges()
  const [section, setSectionState] = useState(() => readDashboardSection(sectionNames, 'Inicio'))
  function setSectionDirect(next) {
    setSectionState(next)
    writeDashboardSection(next, { clearContext: true })
  }
  useEffect(() => {
    const restoreSection = () => {
      if (window.location.pathname !== '/mi-espacio') return
      const next = readDashboardSection(sectionNames, 'Inicio')
      if (next !== section) requestLeave(
        () => setSectionState(next),
        () => replaceDashboardSection(section),
      )
    }
    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [requestLeave, section])
  const [appointmentRecord, setAppointmentRecord] = useState(null)
  function setSection(next) {
    if (next !== section) requestLeave(() => {
      setAppointmentRecord(null)
      setSectionDirect(next)
    })
  }
  function openAppointmentRecord(cita) {
    requestLeave(() => {
      setAppointmentRecord({ userId: cita.id_usuario_paciente, visitId: cita.id_cita })
      setSectionDirect('Pacientes')
    })
  }
  const [citas, setCitas] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [agendaLoading, setAgendaLoading] = useState(true)
  const [agendaError, setAgendaError] = useState('')
  const zone = agendaZone()
  const [talleres, setTalleres] = useState(null)
  const [pendingReports, setPendingReports] = useState(null)
  const [moderationError, setModerationError] = useState('')
  const [communityTab, setCommunityTab] = useState('Facebook')
  const [avatarTiene, setAvatarTiene] = useState(null)
  const [avatarVersion, setAvatarVersion] = useState(0)
  function cambiarFoto(tieneAvatar) {
    setAvatarTiene(Boolean(tieneAvatar))
    setAvatarVersion(previous => previous + 1)
  }
  const [sobre, setSobre] = useState(null)
  const [sobreMensaje, setSobreMensaje] = useState('')
  const [sobreError, setSobreError] = useState('')
  const [sobreErrorTelefono, setSobreErrorTelefono] = useState('')
  const [sobreOcupado, setSobreOcupado] = useState(false)
  const name = profile.nombre.split(' ')[0]

  const refreshAgenda = useCallback(async (quiet = false) => {
    if (!zone) { setAgendaError('El navegador no informó una zona horaria IANA.'); setAgendaLoading(false); return }
    if (quiet !== true) {
      setAgendaLoading(true)
      setAgendaError('')
    }
    try {
      setCitas((await listAppointments(token, zone)).citas)
      setAgendaError('')
    } catch (failure) {
      if (quiet !== true) setAgendaError(failure.message)
    } finally { if (quiet !== true) setAgendaLoading(false) }
  }, [token, zone])

  useEffect(() => {
    if (section === 'Inicio' || section === 'Agenda y Citas') refreshAgenda()
  }, [section, refreshAgenda])

  const weekEnd = new Date(Date.now() + 7 * 86400000)
  const weekAppointments = citas.filter(cita => cita.estado !== 'cancelada' && new Date(cita.inicio_utc) >= new Date() && new Date(cita.inicio_utc) < weekEnd)

  useEffect(() => {
    if (profile.must_change_password) setSection('Perfil')
  }, [profile.must_change_password])

  useEffect(() => {
    let vigente = true
    fetchWorkshops(token)
      .then(lista => { if (vigente) setTalleres(lista) })
      .catch(() => { if (vigente) setTalleres([]) })
    return () => { vigente = false }
  }, [token])

  async function guardarSobre(event) {
    event.preventDefault()
    setSobreError('')
    setSobreErrorTelefono('')
    const telefonoText = (sobre.telefono || '').trim()
    if (telefonoText && !telefonoValido(telefonoText)) {
      setSobreErrorTelefono(TELEFONO_MENSAJE)
      document.getElementById('professional-telefono')?.focus()
      return
    }
    setSobreOcupado(true)
    try {
      const data = await updateSpecialistProfile(token, { telefono: normalizarTelefono(telefonoText), descripcion: sobre.descripcion || '' })
      setSobre(null)
      setSobreMensaje('Tus datos se actualizaron.')
      return data
    } catch (failure) {
      setSobreError(failure?.message || 'No se pudo actualizar en este momento. Intenta de nuevo.')
    } finally {
      setSobreOcupado(false)
    }
  }
  return (
    <DashboardLayout token={token} avatarVersion={avatarVersion}
      contentClassName={profile.rol === 'Nutrióloga' ? 'professional-dark-theme' : ''}
      notifications={<ForumNotifications token={token} canModerate={profile.rol === 'Nutrióloga'}
        onModerationCount={setPendingReports} onModerationError={setModerationError}
        onReview={() => requestLeave(() => { setCommunityTab('Moderación'); setSectionDirect('Comunidad') })} />}
      subtitle="Tu panel profesional."
      tag="PANEL PROFESIONAL"

      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section === 'Pacientes' ? null : section}
      description={
        section === 'Inicio'
          ? 'Tu agenda, tus cursos y la moderación, en un vistazo.'
          : 'Tu acompañamiento profesional, en un solo lugar.'
      }
      sections={sections}
      active={section}
      onSelect={next => { if (next !== section) requestLeave(() => { setCommunityTab('Facebook'); setSectionDirect(next) }) }}
      profile={{ ...profile, tiene_avatar: avatarTiene ?? profile.tiene_avatar }}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconCalendarEvent size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Citas en los próximos siete días</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">{agendaLoading ? 'Cargando…' : agendaError ? 'No disponible' : `${weekAppointments.length} citas`}</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                {agendaError || (weekAppointments.length ? weekAppointments.map(cita => `${cita.inicio_local.slice(0, 16).replace('T', ' ')} ${cita.nombre_paciente || 'Paciente'}`).join('; ') : 'Sin citas próximas en los siguientes siete días.')}
              </p>
              <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                Ver agenda <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconClock size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Citas preparando Meet</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">{agendaLoading ? 'Cargando…' : agendaError ? 'No disponible' : `${citas.filter(cita => cita.estado === 'preparando').length} citas`}</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Si el worker prepara el enlace, confirmará la cita; no requiere aprobación manual.</p>
              <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                Revisar agenda <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconShieldCheck size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>{profile.rol === 'Nutrióloga' ? 'Revisión del Foro' : 'Comunidad'}</h2>
              {profile.rol === 'Nutrióloga' && <strong className="mt-1 block text-[22px] text-[#40373C]">{moderationError ? 'No disponible' : pendingReports === null ? 'Cargando…' : `${pendingReports} pendientes de revisión`}</strong>}
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                {profile.rol === 'Nutrióloga' ? moderationError || 'Revisa publicaciones y comentarios nuevos, ediciones y reportes del Foro.' : 'Lee las publicaciones de Facebook y participa en el Foro.'}
              </p>
              <button className={actionClass} onClick={() => setSection('Comunidad')}>
                Ver comunidad <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
          </div>
          <section className="mt-7 flex items-center justify-between gap-6 rounded-[32px] bg-[#EEE9E8] p-6 lg:p-8">
            <div>
              <span className={eyebrowClass}>TUS CURSOS</span>
              <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight text-[#581E4B]">
                {talleres === null
                  ? 'Cargando tus cursos…'
                  : `${talleres.length} ${talleres.length === 1 ? 'curso' : 'cursos'} para administrar`}
              </h2>
              <p className="text-sm leading-relaxed text-[#796B77]">
                {(talleres || []).filter(item => item.estado === 'Publicado').length} publicados ·{' '}
                {(talleres || []).reduce((total, item) => total + (item.actividades || 0), 0)} actividades abiertas
                para practicar.
              </p>
              <button className={actionClass} onClick={() => setSection('Actividades')}>
                Administrar cursos <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
            <IconSchool className="hidden h-24 w-24 shrink-0 text-[#7A426E]/50 lg:block" aria-hidden />
          </section>
          <CalendarioProfesional
            token={token}
            zone={zone}
            appointments={citas}
            talleres={talleres}
            loading={agendaLoading}
            error={agendaError}
            onRefresh={() => refreshAgenda()}
            onGoAgenda={() => setSection('Agenda y Citas')}
            onGoActividades={() => setSection('Actividades')}
          />
          <p className={demoNoteClass}>Los cursos se guardan en PostgreSQL y las evidencias viven en Google Drive.</p>
        </>
      )}
      {section === 'Agenda y Citas' && (
        <ProfessionalAgenda citas={citas} token={token} zone={zone} loading={agendaLoading} error={agendaError} onRefresh={refreshAgenda}
          onOpenRecord={profile.rol === 'Nutrióloga' ? openAppointmentRecord : undefined} />
      )}
      {section === 'Pacientes' && <PatientsSection key={token} token={token} appointmentRecord={appointmentRecord} onBackToAgenda={() => {
        setAppointmentRecord(null); setSectionDirect('Agenda y Citas')
      }} />}
      {section === 'Actividades' && (
        <TalleresAdmin token={token} />
      )}
      {section === 'Comunidad' && (
        <ComunidadProfesional token={token} profile={profile} tab={communityTab} onTabChange={setCommunityTab} />
      )}
      {section === 'Asistente' && (
        <ChatAssistant profile={profile} token={token} messages={chatMessages} onMessages={setChatMessages} />
      )}
      {section === 'Perfil' && (
        <div className="grid gap-5 max-w-[720px]">
          <section className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-5">
              <ProfileAvatar token={token} nombre={profile.nombre} hasAvatar={avatarTiene ?? Boolean(profile.tiene_avatar)} actions={sobre !== null} onChanged={cambiarFoto} />
              <div className="min-w-[240px] flex-1">
                <h2 className="font-serif text-[24px] font-semibold text-[#581E4B]">{profile.nombre}</h2>
                <span className={noteLabelClass}>ROL</span>
                <p className="mt-1 text-sm font-semibold text-[#40373C]">{profile.rol}</p>
                <span className={noteLabelClass + ' block mt-4'}>CORREO ELECTRÓNICO</span>
                <p className="mt-1 text-sm font-semibold break-words text-[#40373C]">{profile.correo}</p>
              </div>
            </div>
            <div className="mt-7">
              {sobre
                ? <form onSubmit={guardarSobre} noValidate>
                  <label className="account-label" htmlFor="professional-telefono">Teléfono de contacto <span className="profile-optional">(opcional)</span></label>
                  <input id="professional-telefono" className="account-input" type="tel" maxLength={20} placeholder="81-1234-5678" value={sobre.telefono || ''} onChange={event => { setSobre({ ...sobre, telefono: event.target.value }); setSobreErrorTelefono('') }} aria-invalid={Boolean(sobreErrorTelefono)} aria-describedby={sobreErrorTelefono ? 'professional-telefono-error' : undefined} />
                  {sobreErrorTelefono && <p id="professional-telefono-error" role="alert" className="account-error">{sobreErrorTelefono}</p>}
                  <label className="account-label" htmlFor="professional-descripcion">Breve descripción sobre ti <span className="profile-optional">(opcional)</span></label>
                  <textarea id="professional-descripcion" className="account-textarea" rows={4} maxLength={500} value={sobre.descripcion || ''} onChange={event => setSobre({ ...sobre, descripcion: event.target.value })} />
                  {sobreError && <p role="alert" className="account-error">{sobreError}</p>}
                  <div className="account-danger-actions">
                    <button type="button" className="account-secondary" disabled={sobreOcupado} onClick={() => { setSobre(null); setSobreError('') }}>Cancelar</button>
                    <button type="submit" className="account-primary" disabled={sobreOcupado}>Guardar cambios</button>
                  </div>
                </form>
                : <>
                  <dl className="profile-data">
                    <div><dt>A qué te dedicas</dt><dd>{profile.ocupacion || 'Sin definir todavía.'}</dd></div>
                    <div><dt>Sobre ti</dt><dd>{profile.descripcion || 'Sin escribir todavía.'}</dd></div>
                    <div><dt>Teléfono de contacto</dt><dd>{formatTelefono(profile.telefono) || 'Sin agregar todavía.'}</dd></div>
                  </dl>
                  <div className="account-danger-actions">
                    <button type="button" className="account-secondary" onClick={() => setSobre({ telefono: formatTelefono(profile.telefono), descripcion: profile.descripcion || '' })}>Editar mis datos</button>
                  </div>
                </>}
              {sobreMensaje && <p role="status" className="account-status">{sobreMensaje}</p>}
            </div>
            <p className="mt-6 text-sm leading-relaxed text-[#766C72]">
              Estos datos provienen de tu perfil autenticado. El nombre legal, la cédula profesional y el rol los gestiona tu equipo administrativo.
            </p>
          </section>
          <section className={cardClass}>
            <h2 className="font-serif text-[24px] font-semibold text-[#581E4B]">Tu contraseña</h2>
            <PasswordChange token={token} debeCambiar={Boolean(profile.must_change_password)} sinContrasena={Boolean(profile.creada_con_google)} />
          </section>
          <section className={cardClass}>
            <h2 className="font-serif mt-0 font-semibold text-[#581E4B]">Cuentas conectadas</h2>
            <GoogleAccountLink token={token} email={profile.correo} />
          </section>
        </div>
      )}
      <footer className={footerClass}>Flor de higo · Florece desde tu interior</footer>
    </DashboardLayout>
  )
}
