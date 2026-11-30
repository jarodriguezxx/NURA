import { useCallback, useEffect, useState } from 'react'
import {
  IconArrowRight,
  IconCalendarEvent,
  IconBook2,
  IconFolders,
  IconHome2,
  IconSchool,
  IconShieldCheck,
  IconVideo,
} from '@tabler/icons-react'
import GoogleAccountLink from '../../autenticacion/components/GoogleAccountLink.jsx'
import ProfileAvatar from '../../autenticacion/components/ProfileAvatar.jsx'
import PasswordChange from '../../autenticacion/components/PasswordChange.jsx'
import {
  fetchSpecialistTransferDetails,
  updateSpecialistProfile,
  updateSpecialistTransferDetails,
} from '../../../services/perfil.js'
import { normalizarTelefono, telefonoValido, formatTelefono, TELEFONO_MENSAJE } from '../../../services/telefono.js'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import ProfessionalAgenda from '../agenda/ProfessionalAgenda.jsx'
import PatientsSection from '../expediente/PatientsSection.jsx'
import { useUnsavedChanges } from '../../../components/UnsavedChanges.jsx'
import { readDashboardSection, writeDashboardSection, replaceDashboardSection } from '../../../services/dashboardSection.js'
import GestionTalleres from '../talleres/GestionTalleres.jsx'
import ComunidadProfesional from '../gestion/ComunidadProfesional.jsx'
import CalendarioProfesional from '../inicio/CalendarioProfesional.jsx'
import { pendingWorkshopRequests } from '../inicio/inicioModelPro.js'
import { fetchWorkshops } from '../../../services/talleres.js'
import ForumNotifications from '../../../components/comunidad/ForumNotifications.jsx'
import { agendaZone, listAppointments } from '../../../services/agenda.js'
import { sharedDiaryCount } from '../../../services/diario.js'
import ChatAssistant from '../../chatbot/ChatAssistant.jsx'
import './professionalDarkMode.css'
import FloatingAssistant from '../../chatbot/FloatingAssistant.jsx'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda y Citas', icon: IconCalendarEvent },
  { name: 'Pacientes', icon: IconFolders },
  { name: 'Actividades', icon: IconSchool },
  { name: 'Comunidad', icon: IconShieldCheck },
]
const sectionNames = [...sections.map(item => item.name), 'Perfil']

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
  const [actividadInicial, setActividadInicial] = useState(null)
  const [citaInicial, setCitaInicial] = useState(null)
  function setSection(next) {
    if (next !== section) requestLeave(() => {
      setAppointmentRecord(null)
      setActividadInicial(null)
      setCitaInicial(null)
      setSectionDirect(next)
    })
  }
  function openAppointmentRecord(cita) {
    requestLeave(() => {
      setAppointmentRecord({ userId: cita.id_usuario_paciente, visitId: cita.id_cita })
      setSectionDirect('Pacientes')
    })
  }
  function abrirActividadDelCalendario(idActividad) {
    requestLeave(() => {
      setAppointmentRecord(null)
      setCitaInicial(null)
      setActividadInicial(idActividad)
      setSectionDirect('Actividades')
    })
  }
  function abrirCitaDelCalendario(idCita) {
    requestLeave(() => {
      setAppointmentRecord(null)
      setActividadInicial(null)
      setCitaInicial(idCita)
      setSectionDirect('Agenda y Citas')
    })
  }
  const [citas, setCitas] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [agendaLoading, setAgendaLoading] = useState(true)
  const [agendaError, setAgendaError] = useState('')
  const [diarioHoyTotal, setDiarioHoyTotal] = useState(null)
  const [diarioHoyError, setDiarioHoyError] = useState(false)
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
  const [transferencia, setTransferencia] = useState(null)
  const [transferenciaError, setTransferenciaError] = useState('')
  const [transferenciaMensaje, setTransferenciaMensaje] = useState('')
  const [transferenciaOcupada, setTransferenciaOcupada] = useState(false)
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

  useEffect(() => {
    if (section !== 'Inicio' || profile.rol !== 'Nutrióloga') return
    let vigente = true
    const refreshDiaryCount = async () => {
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      try {
        const total = await sharedDiaryCount(token, { desde: today, hasta: today })
        if (vigente) {
          setDiarioHoyTotal(total)
          setDiarioHoyError(false)
        }
      } catch {
        if (vigente) setDiarioHoyError(true)
      }
    }
    void refreshDiaryCount()
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void refreshDiaryCount()
    }, 60_000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshDiaryCount()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      vigente = false
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [profile.rol, section, token])

  useEffect(() => {
    if (section !== 'Perfil' || profile.rol !== 'Nutrióloga') return
    let vigente = true
    setTransferencia(null)
    setTransferenciaError('')
    fetchSpecialistTransferDetails(token)
      .then(data => { if (vigente) setTransferencia(data) })
      .catch(failure => { if (vigente) setTransferenciaError(failure.message) })
    return () => { vigente = false }
  }, [profile.rol, section, token])

  const weekEnd = new Date(Date.now() + 7 * 86400000)
  const weekAppointments = citas.filter(cita => cita.estado !== 'cancelada' && new Date(cita.inicio_utc) >= new Date() && new Date(cita.inicio_utc) < weekEnd)
  const solicitudesPendientes = pendingWorkshopRequests(talleres)

  useEffect(() => {
    if (profile.must_change_password) setSection('Perfil')
  }, [profile.must_change_password])

  useEffect(() => {
    let vigente = true
    const cargar = async (silencioso = false) => {
      try {
        const lista = await fetchWorkshops(token)
        if (vigente) setTalleres(lista)
      } catch {
        // Un fallo al refrescar no debe borrar el aviso que ya estaba visible.
        if (vigente && !silencioso) setTalleres([])
      }
    }
    void cargar()
    if (section !== 'Inicio') return () => { vigente = false }

    const alVolver = () => {
      if (document.visibilityState === 'visible') void cargar(true)
    }
    const interval = setInterval(alVolver, 30_000)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      vigente = false
      clearInterval(interval)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [token, section])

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
  async function guardarTransferencia(event) {
    event.preventDefault()
    setTransferenciaError('')
    setTransferenciaMensaje('')
    setTransferenciaOcupada(true)
    try {
      const data = await updateSpecialistTransferDetails(token, transferencia)
      setTransferencia(data)
      setTransferenciaMensaje(data.cambio
        ? 'Datos actualizados. Los pagos ya reservados conservan sus datos originales; los pagos nuevos usarán esta cuenta.'
        : 'Tus datos de transferencia se guardaron.')
    } catch (failure) {
      setTransferenciaError(failure.message)
    } finally {
      setTransferenciaOcupada(false)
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

      title={section === 'Inicio' ? <>Hola, <em className="ui-link font-normal not-italic">{name}.</em></> : section === 'Pacientes' ? null : section}
      sections={sections}
      active={section}
      onSelect={next => { if (next !== section) requestLeave(() => { setCommunityTab('Facebook'); setSectionDirect(next) }) }}
      profile={{ ...profile, tiene_avatar: avatarTiene ?? profile.tiene_avatar }}
      onProfile={() => setSection('Perfil')}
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
              {profile.rol === 'Nutrióloga' ? <>
                <span className={cardIconClass} aria-hidden="true"><IconBook2 size={20} stroke={1.5} /></span>
                <h2 className={cardTitleClass}>Entradas del diario hoy</h2>
                <strong className="mt-1 block text-[22px] text-[#40373C]">
                  {diarioHoyError ? 'No disponible' : diarioHoyTotal === null ? 'Cargando…' : diarioHoyTotal === 0 ? 'Sin entradas hoy' : `${diarioHoyTotal} ${diarioHoyTotal === 1 ? 'entrada' : 'entradas'}`}
                </strong>
                <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Revisa los registros que tus pacientes compartieron hoy</p>
                <button className={actionClass} onClick={() => setSection('Pacientes')}>
                  Ver pacientes <IconArrowRight size={16} aria-hidden="true" />
                </button>
              </> : <>
                <span className={cardIconClass} aria-hidden="true"><IconVideo size={20} stroke={1.5} /></span>
                <h2 className={cardTitleClass}>Citas Virtuales</h2>
                <strong className="mt-1 block text-[22px] text-[#40373C]">{agendaLoading ? 'Cargando…' : agendaError ? 'No disponible' : `${citas.filter(cita => cita.estado === 'preparando').length} citas`}</strong>
                <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Conecta a distancia con tus pacientes</p>
                <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                  Revisar agenda <IconArrowRight size={16} aria-hidden="true" />
                </button>
              </>}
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
              <span className={eyebrowClass}>TUS ACTIVIDADES</span>
              <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight text-[#581E4B]">
                {talleres === null
                  ? 'Cargando tus actividades…'
                  : `${talleres.length} ${talleres.length === 1 ? 'actividad' : 'actividades'} para administrar`}
              </h2>
              <p className="text-sm leading-relaxed text-[#796B77]">
                {(talleres || []).filter(item => item.estado === 'Publicado').length} publicadas ·{' '}
                {(talleres || []).reduce((total, item) => total + (item.actividades || 0), 0)} actividades abiertas
                para practicar.
              </p>
              {solicitudesPendientes > 0 && (
                <div role="status" className="mt-3 rounded-2xl border border-[#EBC4CE] bg-[#FFF5F7] px-4 py-3 dark:border-[#6d3542] dark:bg-[#3a2029]">
                  <p className="text-sm font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">
                    {solicitudesPendientes} {solicitudesPendientes === 1 ? 'paciente quiere' : 'pacientes quieren'} ingresar a una actividad
                  </p>
                  <p className="mt-1 text-xs text-[#766C72] dark:text-[#c9b3bd]">Solicitudes esperando tu respuesta.</p>
                  <button className={actionClass} onClick={() => setSection('Actividades')}>
                    Revisar solicitudes <IconArrowRight size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              <button className={actionClass} onClick={() => setSection('Actividades')}>
                Administrar actividades <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
            <IconSchool className="hidden h-24 w-24 shrink-0 text-[#7A426E]/50 lg:block" aria-hidden />
          </section>
          <CalendarioProfesional
            token={token}
            zone={zone}
            rol={profile.rol}
            appointments={citas}
            talleres={talleres}
            loading={agendaLoading}
            error={agendaError}
            onRefresh={() => refreshAgenda()}
            onGoAgenda={() => setSection('Agenda y Citas')}
            onGoActividades={() => setSection('Actividades')}
            onGoActivity={abrirActividadDelCalendario}
            onGoCita={abrirCitaDelCalendario}
          />
          <p className={demoNoteClass}>Las actividades se guardan en PostgreSQL y las evidencias viven en Google Drive.</p>
        </>
      )}
      {section === 'Agenda y Citas' && (
        <ProfessionalAgenda citas={citas} token={token} zone={zone} rol={profile.rol} loading={agendaLoading} error={agendaError} onRefresh={refreshAgenda}
          citaInicial={citaInicial}
          onOpenRecord={profile.rol === 'Nutrióloga' ? openAppointmentRecord : undefined} />
      )}
      {section === 'Pacientes' && <PatientsSection key={token} token={token} appointmentRecord={appointmentRecord} onBackToAgenda={() => {
        setAppointmentRecord(null); setSectionDirect('Agenda y Citas')
      }} />}
      {section === 'Actividades' && (
        <GestionTalleres token={token} actividadInicial={actividadInicial} />
      )}
      {section === 'Comunidad' && (
        <ComunidadProfesional token={token} profile={profile} tab={communityTab} onTabChange={setCommunityTab} />
      )}
      <FloatingAssistant
  profile={profile}
  token={token}
  messages={chatMessages}
  onMessages={setChatMessages}
  destinos={{
    inicio: 'Inicio',
    agenda: 'Agenda y Citas',
    pacientes: 'Pacientes',
    actividades: 'Actividades',
    comunidad: 'Comunidad',
    perfil: 'Perfil',
  }}
  onNavigate={setSection}
/>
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
          {profile.rol === 'Nutrióloga' && (
            <section className={cardClass} aria-labelledby="transfer-profile-title">
              <h2 id="transfer-profile-title" className="font-serif text-[24px] font-semibold text-[#581E4B]">
                Datos para recibir transferencias
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                Esta misma cuenta se muestra en las instrucciones de pago de citas y actividades.
              </p>
              <div className="mt-4 rounded-2xl border border-[#E9D9B2] bg-[#FFF8E8] p-4 text-sm leading-relaxed text-[#594516]" role="note">
                Si cambias la cuenta, las reservas de pago existentes conservan los datos con que se generaron.
                Las nuevas reservas mostrarán la cuenta actualizada. Avisa a tus pacientes antes de realizar
                transferencias que ya tengan pendientes.
              </div>
              {transferenciaError && <p role="alert" className="account-error mt-4">{transferenciaError}</p>}
              {!transferencia && !transferenciaError && <p role="status" className="mt-4 text-sm text-muted">Cargando datos de transferencia…</p>}
              {transferencia && <form className="mt-5" onSubmit={guardarTransferencia}>
                <label className="account-label" htmlFor="professional-bank">Banco</label>
                <input id="professional-bank" className="account-input" maxLength={100} value={transferencia.banco || ''}
                  onChange={event => setTransferencia({ ...transferencia, banco: event.target.value })} />
                <label className="account-label" htmlFor="professional-bank-holder">Titular de la cuenta</label>
                <input id="professional-bank-holder" className="account-input" maxLength={120} value={transferencia.titular || ''}
                  onChange={event => setTransferencia({ ...transferencia, titular: event.target.value })} />
                <label className="account-label" htmlFor="professional-bank-clabe">CLABE interbancaria</label>
                <input id="professional-bank-clabe" className="account-input" inputMode="numeric" autoComplete="off"
                  maxLength={18} value={transferencia.clabe || ''}
                  aria-describedby="professional-bank-clabe-hint"
                  onChange={event => setTransferencia({ ...transferencia, clabe: event.target.value.replace(/\D/g, '').slice(0, 18) })} />
                <p id="professional-bank-clabe-hint" className="mt-1 text-xs text-muted">Escribe los 18 dígitos, sin espacios.</p>
                {!transferencia.completa && <p className="mt-3 text-sm text-amber-800">
                  Completa banco, titular y CLABE para mostrar instrucciones de transferencia.
                </p>}
                <div className="account-danger-actions">
                  <button type="submit" className="account-primary" disabled={transferenciaOcupada}>
                    {transferenciaOcupada ? 'Guardando…' : 'Guardar datos de transferencia'}
                  </button>
                </div>
                {transferenciaMensaje && <p role="status" className="account-status">{transferenciaMensaje}</p>}
              </form>}
            </section>
          )}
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
