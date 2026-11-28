import { useCallback, useEffect, useRef, useState } from 'react'
import {
  IconArrowRight,
  IconCalendarEvent,
  IconChartLine,
  IconHeart,
  IconHome2,
  IconLeaf,
  IconPlus,
  IconSchool,
  IconSparkles,
  IconUsersGroup,
} from '@tabler/icons-react'
import { useUnsavedChanges } from '../../../components/UnsavedChanges.jsx'
import { readDashboardSection, writeDashboardSection, replaceDashboardSection } from '../../../services/dashboardSection.js'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import ForumNotifications from '../../../components/comunidad/ForumNotifications.jsx'
import PatientAgenda from '../agenda/PatientAgenda.jsx'
import CommunityFeed from '../comunidad/CommunityFeed.jsx'
import DiarySection from '../diario/DiarySection.jsx'
import PatientProfile from '../perfil/PatientProfile.jsx'
import { updateProfile } from '../../../services/perfil.js'
import ActividadesPaciente, { VISTAS_ACTIVIDAD } from '../actividades/ActividadesPaciente.jsx'
import ActividadesInicio from '../inicio/ActividadesInicio.jsx'
import CalendarioInicio from '../inicio/CalendarioInicio.jsx'
import { useActividadesInicio } from '../inicio/useActividadesInicio.js'
import { agendaZone, bookAppointment, listAppointments, listSpecialists } from '../../../services/agenda.js'
import ChatAssistant from '../../chatbot/ChatAssistant.jsx'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda', icon: IconCalendarEvent },
  { name: 'Diario', icon: IconHeart },
  { name: 'Comunidad', icon: IconUsersGroup },
  { name: 'Actividades', icon: IconSchool },
  { name: 'Asistente', icon: IconSparkles },
]
const sectionNames = sections.map(item => item.name)

const VISTA_PARAM = 'vista'

// Pestaña inicial de Actividades: ?actividad manda, luego ?vista y por último
// los enlaces antiguos (?seccion=Actividades próximas|Mis actividades).
function leerVistaActividades(conActividad) {
  if (conActividad) return 'Mis actividades'
  const params = new URLSearchParams(window.location.search)
  const vista = params.get(VISTA_PARAM)
  if (VISTAS_ACTIVIDAD.includes(vista)) return vista
  const seccion = params.get('seccion')
  if (seccion === 'Mis actividades') return 'Mis actividades'
  return 'Disponibles'
}

function esSeccionLegada(seccion) {
  return seccion === 'Actividades próximas' || seccion === 'Mis actividades'
}

const footerClass = 'mt-10 text-center text-xs text-muted'

function DiaryHome({ entries, total, onRegister, onHistory }) {
  const hoy = new Date()
  const keyOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const registroHoy = entries.some(entry => entry.fecha.startsWith(keyOf(hoy)))
  return (
    <section aria-label="Opciones del diario" className="grid gap-3 sm:grid-cols-2 sm:gap-5">
      <button type="button" onClick={onRegister} aria-labelledby="diary-register-option"
        className="nura-card flex w-full items-center gap-4 p-5 text-left transition-colors hover:border-lila-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lila-500">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]" aria-hidden="true">
          <IconHeart size={22} stroke={1.5} />
        </span>
        <span className="min-w-0 flex-1">
          <span id="diary-register-option" className="block text-base font-semibold leading-snug text-ink">Registrar un momento</span>
          <span className="mt-1 block text-sm leading-relaxed text-muted">Cómo te sientes antes y después de comer.</span>
          <span className="ui-link mt-2 block text-sm font-medium">Comenzar mi registro</span>
        </span>
        <IconArrowRight className="ui-link shrink-0" size={19} aria-hidden="true" />
      </button>
      <button type="button" onClick={onHistory} aria-labelledby="diary-history-option"
        className="nura-card flex w-full items-center gap-4 p-5 text-left transition-colors hover:border-lila-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lila-500">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]" aria-hidden="true">
          <IconChartLine size={22} stroke={1.5} />
        </span>
        <span className="min-w-0 flex-1">
          <span id="diary-history-option" className="block text-base font-semibold leading-snug text-ink">Mi historial</span>
          <span className="mt-1 block text-sm leading-relaxed text-muted">{total} {total === 1 ? 'registro guardado' : 'registros guardados'}{registroHoy ? ' · Ya registraste hoy.' : '.'}</span>
          <span className="ui-link mt-2 block text-sm font-medium">Ver mi historial</span>
        </span>
        <IconArrowRight className="ui-link shrink-0" size={19} aria-hidden="true" />
      </button>
    </section>
  )
}

export default function Dashboard({ profile, onLogout, token }) {
  const { requestLeave } = useUnsavedChanges()
  const [actividadInicial, setActividadInicial] = useState(() => {
    const id = Number(new URLSearchParams(window.location.search).get('actividad'))
    return Number.isSafeInteger(id) && id > 0 ? id : null
  })
  const [fichaInicial, setFichaInicial] = useState(() => {
    const id = Number(new URLSearchParams(window.location.search).get('ficha'))
    return Number.isSafeInteger(id) && id > 0 ? id : null
  })
  const [citaInicial] = useState(() => { const id = Number(new URLSearchParams(window.location.search).get('cita')); return Number.isSafeInteger(id) && id > 0 ? id : null })
  const defaultSection = citaInicial ? 'Agenda'
    : actividadInicial || esSeccionLegada(new URLSearchParams(window.location.search).get('seccion')) ? 'Actividades' : 'Inicio'
  const [section, setSectionState] = useState(() => readDashboardSection(sectionNames, defaultSection))
  const [vistaActividades, setVistaActividades] = useState(() => leerVistaActividades(Boolean(actividadInicial)))

  function fijarURLActividades(vista) {
    const url = new URL(window.location.href)
    url.searchParams.set('seccion', 'Actividades')
    url.searchParams.set(VISTA_PARAM, vista)
    url.searchParams.delete('actividad')
    url.searchParams.delete('ficha')
    url.searchParams.delete('cita')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }
  // Cambio de pestaña dentro de Actividades: conserva la URL para que la vista
  // sobreviva a una recarga.
  function cambiarVistaActividades(vista) {
    setVistaActividades(vista)
    if (vista !== 'Mis actividades') {
      setActividadInicial(null)
      setFichaInicial(null)
    }
    fijarURLActividades(vista)
  }
  // Entrada desde otra sección (menú, «Explorar actividades» o enlace legado).
  function abrirActividades(vista) {
    requestLeave(() => {
      setAgendaDialog(null)
      setActividadInicial(null)
      setFichaInicial(null)
      setVistaActividades(vista)
      setSectionState('Actividades')
      writeDashboardSection('Actividades', { clearContext: true })
      fijarURLActividades(vista)
    })
  }
  // Entradas desde el calendario del Inicio: abren el curso o la ficha concreta,
  // o el detalle de la cita en Agenda, conservando la navegación por pestañas.
  function abrirActividadDelCalendario(idActividad, idFicha = null) {
    if (!idActividad) return
    requestLeave(() => {
      setAgendaDialog(null)
      setActividadInicial(idActividad)
      setFichaInicial(idFicha)
      setVistaActividades('Mis actividades')
      setSectionState('Actividades')
      writeDashboardSection('Actividades', { clearContext: true })
      const url = new URL(window.location.href)
      url.searchParams.set('seccion', 'Actividades')
      url.searchParams.set(VISTA_PARAM, 'Mis actividades')
      url.searchParams.set('actividad', String(idActividad))
      if (idFicha) url.searchParams.set('ficha', String(idFicha))
      else url.searchParams.delete('ficha')
      url.searchParams.delete('cita')
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    })
  }
  function abrirCitaDelCalendario(idCita) {
    requestLeave(() => {
      setActividadInicial(null)
      setFichaInicial(null)
      setAgendaDialog({ kind: 'details', id: idCita })
      setSectionState('Agenda')
      writeDashboardSection('Agenda', { clearContext: true })
      const url = new URL(window.location.href)
      url.searchParams.set('seccion', 'Agenda')
      url.searchParams.set('cita', String(idCita))
      url.searchParams.delete('actividad')
      url.searchParams.delete('ficha')
      url.searchParams.delete(VISTA_PARAM)
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    })
  }
  function setSectionDirect(next) {
    setSectionState(next)
    if (next !== 'Actividades') {
      setActividadInicial(null)
      setFichaInicial(null)
    }
    if (next !== 'Agenda') setAgendaDialog(null)
    writeDashboardSection(next, { clearContext: true })
    const url = new URL(window.location.href)
    let changed = false
    if (next !== 'Actividades') {
      for (const param of [VISTA_PARAM, 'actividad', 'ficha']) {
        if (url.searchParams.delete(param)) changed = true
      }
      if (next !== 'Agenda' && url.searchParams.delete('cita')) changed = true
    }
    if (changed) window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }
  function setSection(next) { requestLeave(() => setSectionDirect(next)) }
  // Normaliza enlaces antiguos (?seccion=Actividades próximas|Mis actividades)
  // y completa ?vista= cuando la URL queda incompleta.
  useEffect(() => {
    const url = new URL(window.location.href)
    const seccion = url.searchParams.get('seccion')
    if (section === 'Actividades' && esSeccionLegada(seccion)) {
      url.searchParams.set('seccion', 'Actividades')
      url.searchParams.set(VISTA_PARAM, vistaActividades)
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    } else if (section === 'Actividades' && url.searchParams.get(VISTA_PARAM) !== vistaActividades) {
      url.searchParams.set(VISTA_PARAM, vistaActividades)
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    }
  }, [section, vistaActividades])
  useEffect(() => {
    const restoreSection = () => {
      if (window.location.pathname !== '/mi-espacio') return
      const next = readDashboardSection(sectionNames, defaultSection)
      if (next !== section) requestLeave(
        () => setSectionState(next),
        () => replaceDashboardSection(section),
      )
    }
    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [defaultSection, requestLeave, section, sectionNames])
  const [appointments, setAppointments] = useState([])
  const [specialists, setSpecialists] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [agendaLoading, setAgendaLoading] = useState(true)
  const [agendaError, setAgendaError] = useState('')
  const agendaRequestId = useRef(0)
  const zone = agendaZone()
  const [agendaDialog, setAgendaDialog] = useState(() => citaInicial ? { kind: 'details', id: citaInicial } : null)
  const { actividades, loading: actividadesLoading, error: actividadesError } = useActividadesInicio(token)
  const [patientDetails, setPatientDetails] = useState(() => ({
    nombre: profile.nombre, pseudonym: profile.pseudonimo || '', usePseudonym: profile.usar_pseudonimo ?? true,
    goals: profile.metas ?? [], ocupacion: profile.ocupacion || '', descripcion: profile.descripcion || '',
    telefono: profile.telefono || '',
  }))
  const [avatarTiene, setAvatarTiene] = useState(null)
  const [avatarVersion, setAvatarVersion] = useState(0)
  function cambiarFoto(tieneAvatar) {
    setAvatarTiene(Boolean(tieneAvatar))
    setAvatarVersion(previous => previous + 1)
  }
  const displayedProfile = { ...profile, nombre: patientDetails.nombre, tiene_avatar: avatarTiene ?? profile.tiene_avatar }
  const name = patientDetails.nombre.split(' ')[0]

  const refreshAgenda = useCallback(async (quiet = false) => {
    const requestId = ++agendaRequestId.current
    if (!zone) { setAgendaError('Tu navegador no informó una zona horaria IANA.'); return }
    if (quiet !== true) {
      setAgendaLoading(true)
      setAgendaError('')
    }
    try {
      const [catalog, data] = await Promise.all([listSpecialists(token), listAppointments(token, zone)])
      if (requestId !== agendaRequestId.current) return
      setSpecialists(catalog.especialistas)
      setAppointments(data.citas)
      setAgendaError('')
      return data.citas
    } catch (failure) {
      if (quiet !== true && requestId === agendaRequestId.current) setAgendaError(failure.message)
    } finally { if (quiet !== true && requestId === agendaRequestId.current) setAgendaLoading(false) }
  }, [token, zone])

  useEffect(() => {
    if (section === 'Inicio' || section === 'Agenda') refreshAgenda()
  }, [section, refreshAgenda])

  async function reserve(values) {
    const booked = await bookAppointment(token, values)
    setAppointments(previous => [booked, ...previous.filter(item => item.id_cita !== booked.id_cita)].slice(0, 100))
    await refreshAgenda()
    return booked
  }

  async function guardarPerfil(valores) {
    const data = await updateProfile(token, {
      nombre: valores.nombre,
      ocupacion: valores.ocupacion ?? '',
      descripcion: valores.descripcion ?? '',
      pseudonimo: valores.pseudonym ?? '',
      usar_pseudonimo: valores.usePseudonym ?? true,
      metas: valores.goals ?? [],
      telefono: valores.telefono ?? '',
    })
    setPatientDetails(previous => ({
      ...previous,
      nombre: data.nombre, pseudonym: data.pseudonimo, usePseudonym: data.usar_pseudonimo,
      goals: data.metas ?? [], ocupacion: data.ocupacion || '', descripcion: data.descripcion || '',
      telefono: data.telefono || '',
    }))
  }

  return (
    <DashboardLayout token={token} avatarVersion={avatarVersion}
      notifications={<ForumNotifications token={token} />}
      onProfile={() => requestLeave(() => { setAgendaDialog(null); setSectionDirect('Mi perfil') })}

      headerActions={section === 'Agenda' && (
        <button className="nura-btn bg-lila-500 text-white shadow-[0_10px_24px_-10px_rgba(106,74,163,.7)] hover:bg-lila-700" onClick={() => setAgendaDialog({ kind: 'book' })} disabled={agendaLoading || Boolean(agendaError) || !zone}>
          <IconPlus size={20} aria-hidden="true" /> Agendar cita
        </button>
      )}
      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section}
      description={
        section === 'Diario' ? 'Elige qué quieres hacer.' : section === 'Inicio'
          ? ''
          : section === 'Mi perfil' ? 'Tu espacio, tus metas y tu manera de cuidarte.'
            : section === 'Actividades'
              ? 'Explora las disponibles y consulta tus inscripciones.'
              : section === 'Asistente' ? 'Pregunta con tus propias palabras y te respondo con tu información en Flor de higo.'
                : 'Tu acompañamiento, en un solo lugar.'
      }
      sections={sections}
      active={section}
      onSelect={(next) => { if (next !== section) requestLeave(() => { setAgendaDialog(null); setSectionDirect(next) }) }}
      profile={displayedProfile}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <section className="relative mb-8 overflow-hidden">
            <p className="text-xl leading-snug text-lila-500">Cuídate, aprende y comparte<br />en un solo lugar.</p>
            <div className="mt-6 flex flex-col items-start gap-3">
              <button
                type="button"
                className="nura-btn bg-lila-500 text-white shadow-[0_10px_24px_-10px_rgba(106,74,163,.7)] hover:bg-lila-700"
                onClick={() => abrirActividades('Disponibles')}
              >
                Explorar actividades <IconArrowRight size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="nura-btn nura-btn-soft"
                onClick={() => { setSection('Agenda'); setAgendaDialog({ kind: 'book' }) }}
              >
                Agendar cita
              </button>
            </div>
            <IconLeaf size={120} stroke={0.6} className="pointer-events-none absolute right-0 top-1/2 hidden -translate-y-1/2 text-lila-300/50 md:block" aria-hidden />
          </section>

          <ActividadesInicio
            actividades={actividades}
            loading={actividadesLoading}
            error={actividadesError}
            onVer={() => abrirActividades('Mis actividades')}
          />

          <CalendarioInicio
            token={token}
            zone={zone}
            appointments={appointments}
            specialists={specialists}
            actividades={actividades}
            actividadesError={actividadesError}
            loading={agendaLoading}
            error={agendaError}
            onRefresh={() => refreshAgenda()}
            onGoAgenda={() => setSection('Agenda')}
            onGoDiary={() => setSection('Diario')}
            onGoCita={abrirCitaDelCalendario}
            onGoActivity={abrirActividadDelCalendario}
          />
        </>
      )}

      {section === 'Diario' && <DiarySection token={token} Home={DiaryHome} />}
      {section === 'Agenda' && (
        <PatientAgenda appointments={appointments} specialists={specialists} token={token} zone={zone} loading={agendaLoading} error={agendaError} onRefresh={refreshAgenda} onBook={reserve} dialog={agendaDialog} onDialog={setAgendaDialog} />
      )}
      {section === 'Actividades' && (
        <ActividadesPaciente token={token} profile={displayedProfile}
          vista={vistaActividades} onVista={cambiarVistaActividades}
          actividadInicial={actividadInicial} fichaInicial={fichaInicial}
          onAbrirListado={() => {
            setActividadInicial(null)
            setFichaInicial(null)
            const url = new URL(window.location.href)
            url.searchParams.delete('actividad')
            url.searchParams.delete('ficha')
            window.history.replaceState({}, '', url.pathname + url.search + url.hash)
          }} />
      )}
      {section === 'Comunidad' && (
        <CommunityFeed token={token} />
      )}
      {section === 'Mi perfil' && (
        <PatientProfile token={token} account={displayedProfile} details={patientDetails} onSave={guardarPerfil} onAvatarChanged={cambiarFoto} onAccountDeleted={onLogout} />
      )}
      {section === 'Asistente' && (
        <ChatAssistant profile={displayedProfile} token={token} messages={chatMessages} onMessages={setChatMessages} />
      )}
      <footer className={footerClass}>Flor de higo · Florece desde tu interior</footer>
    </DashboardLayout>
  )
}
