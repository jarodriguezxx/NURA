import { useCallback, useEffect, useRef, useState } from 'react'
import {
  IconArrowRight,
  IconCalendarEvent,
  IconChartLine,
  IconHeart,
  IconHome2,
  IconLeaf,
  IconPlus,
  IconSparkles,
  IconSchool,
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
import FloatingAssistant from '../../chatbot/FloatingAssistant.jsx'
import { abrirAsistente } from '../../chatbot/abrirAsistente.js'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda', icon: IconCalendarEvent },
  { name: 'Diario', icon: IconHeart },
  { name: 'Comunidad', icon: IconUsersGroup },
  { name: 'Actividades', icon: IconSchool },
]

const sectionNames = sections.map(item => item.name)
const VISTA_PARAM = 'vista'

const DESTINOS_ASISTENTE = {
  inicio: 'Inicio',
  agenda: 'Agenda',
  diario: 'Diario',
  comunidad: 'Comunidad',
  actividades: 'Actividades',
  mis_actividades: 'Actividades',
  perfil: 'Mi perfil',
}

const cardClass = 'nura-card p-6'
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'
const cardTitleClass = 'mt-5 text-[19px] font-medium leading-[1.25] text-ink'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-medium text-lila-500 hover:underline'
const footerClass = 'mt-10 text-center text-xs text-muted'

function leerVistaActividades(conActividad) {
  if (conActividad) return 'Mis actividades'

  const params = new URLSearchParams(window.location.search)
  const vista = params.get(VISTA_PARAM)

  if (VISTAS_ACTIVIDAD.includes(vista)) return vista
  if (params.get('seccion') === 'Mis actividades') return 'Mis actividades'

  return 'Disponibles'
}

function esSeccionLegada(seccion) {
  return seccion === 'Actividades próximas' || seccion === 'Mis actividades'
}

function DiaryHome({ entries, total, onRegister, onHistory }) {
  const hoy = new Date()
  const keyOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const registroHoy = entries.some(entry => entry.fecha.startsWith(keyOf(hoy)))

  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        <article className={cardClass}>
          <span className={cardIconClass} aria-hidden="true"><IconHeart size={20} stroke={1.5} /></span>
          <h3 className={cardTitleClass}>Registrar un momento</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
            Un registro amable en 3 pasos: contexto, cómo llegaste y cómo te sentiste después.
          </p>
          <button className={actionClass} onClick={onRegister}>
            Comenzar mi registro <IconArrowRight size={16} aria-hidden="true" />
          </button>
        </article>

        <article className={cardClass}>
          <span className={cardIconClass} aria-hidden="true"><IconChartLine size={20} stroke={1.5} /></span>
          <h3 className={cardTitleClass}>Mi historial</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
            {total} {total === 1 ? 'registro' : 'registros'} en tu historial. {registroHoy ? 'Ya registraste hoy; tómate el día con calma.' : 'Hoy puede ser un buen momento para escribir.'}
          </p>
          <button className={actionClass} onClick={onHistory}>
            Ver mi historial <IconArrowRight size={16} aria-hidden="true" />
          </button>
        </article>
      </div>
    </>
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

  const [pagoInicial, setPagoInicial] = useState(() => {
    const id = Number(new URLSearchParams(window.location.search).get('pago'))
    return Number.isSafeInteger(id) && id > 0 ? id : null
  })

  const [citaInicial] = useState(() => {
    const id = Number(new URLSearchParams(window.location.search).get('cita'))
    return Number.isSafeInteger(id) && id > 0 ? id : null
  })

  const defaultSection = citaInicial
    ? 'Agenda'
    : actividadInicial || esSeccionLegada(new URLSearchParams(window.location.search).get('seccion'))
      ? 'Actividades'
      : 'Inicio'

  const [section, setSectionState] = useState(() => readDashboardSection(sectionNames, defaultSection))
  const [vistaActividades, setVistaActividades] = useState(() => leerVistaActividades(Boolean(actividadInicial)))

  function fijarURLActividades(vista) {
    const url = new URL(window.location.href)
    url.searchParams.set('seccion', 'Actividades')
    url.searchParams.set(VISTA_PARAM, vista)
    url.searchParams.delete('actividad')
    url.searchParams.delete('ficha')
    url.searchParams.delete('pago')
    url.searchParams.delete('cita')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }

  function cambiarVistaActividades(vista) {
    setVistaActividades(vista)

    if (vista !== 'Mis actividades') {
      setActividadInicial(null)
      setFichaInicial(null)
      setPagoInicial(null)
    }

    fijarURLActividades(vista)
  }

  function abrirActividades(vista) {
    requestLeave(() => {
      setAgendaDialog(null)
      setActividadInicial(null)
      setFichaInicial(null)
      setPagoInicial(null)
      setVistaActividades(vista)
      setSectionState('Actividades')
      writeDashboardSection('Actividades', { clearContext: true })
      fijarURLActividades(vista)
    })
  }

  function abrirActividadDelCalendario(idActividad, idFicha = null) {
    if (!idActividad) return

    requestLeave(() => {
      setAgendaDialog(null)
      setActividadInicial(idActividad)
      setFichaInicial(idFicha)
      setPagoInicial(null)
      setVistaActividades('Mis actividades')
      setSectionState('Actividades')
      writeDashboardSection('Actividades', { clearContext: true })

      const url = new URL(window.location.href)
      url.searchParams.set('seccion', 'Actividades')
      url.searchParams.set(VISTA_PARAM, 'Mis actividades')
      url.searchParams.set('actividad', String(idActividad))

      if (idFicha) url.searchParams.set('ficha', String(idFicha))
      else url.searchParams.delete('ficha')

      url.searchParams.delete('pago')
      url.searchParams.delete('cita')
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    })
  }

  function abrirPagoActividad(idActividad) {
    if (!idActividad) return

    requestLeave(() => {
      setAgendaDialog(null)
      setActividadInicial(null)
      setFichaInicial(null)
      setPagoInicial(idActividad)
      setVistaActividades('Disponibles')
      setSectionState('Actividades')
      writeDashboardSection('Actividades', { clearContext: true })

      const url = new URL(window.location.href)
      url.searchParams.set('seccion', 'Actividades')
      url.searchParams.set(VISTA_PARAM, 'Disponibles')
      url.searchParams.set('pago', String(idActividad))
      url.searchParams.delete('actividad')
      url.searchParams.delete('ficha')
      url.searchParams.delete('cita')
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    })
  }

  function abrirCitaDelCalendario(idCita) {
    requestLeave(() => {
      setActividadInicial(null)
      setFichaInicial(null)
      setPagoInicial(null)
      setAgendaDialog({ kind: 'details', id: idCita })
      setSectionState('Agenda')
      writeDashboardSection('Agenda', { clearContext: true })

      const url = new URL(window.location.href)
      url.searchParams.set('seccion', 'Agenda')
      url.searchParams.set('cita', String(idCita))
      url.searchParams.delete('actividad')
      url.searchParams.delete('ficha')
      url.searchParams.delete('pago')
      url.searchParams.delete(VISTA_PARAM)
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    })
  }

  function setSectionDirect(next) {
    setSectionState(next)

    if (next !== 'Actividades') {
      setActividadInicial(null)
      setFichaInicial(null)
      setPagoInicial(null)
    }

    if (next !== 'Agenda') setAgendaDialog(null)

    writeDashboardSection(next, { clearContext: true })

    const url = new URL(window.location.href)
    let changed = false

    if (next !== 'Actividades') {
      for (const param of [VISTA_PARAM, 'actividad', 'ficha', 'pago']) {
        if (url.searchParams.delete(param)) changed = true
      }

      if (next !== 'Agenda' && url.searchParams.delete('cita')) changed = true
    }

    if (changed) {
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    }
  }

  function setSection(next) {
    requestLeave(() => setSectionDirect(next))
  }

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

      if (next !== section) {
        requestLeave(
          () => setSectionState(next),
          () => replaceDashboardSection(section),
        )
      }
    }

    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [defaultSection, requestLeave, section])

  const [appointments, setAppointments] = useState([])
  const [specialists, setSpecialists] = useState([])
  const [assignmentRequired, setAssignmentRequired] = useState(false)
  const [chatMessages, setChatMessages] = useState([])
  const [agendaLoading, setAgendaLoading] = useState(true)
  const [agendaError, setAgendaError] = useState('')
  const agendaRequestId = useRef(0)
  const zone = agendaZone()
  const [agendaDialog, setAgendaDialog] = useState(() => citaInicial ? { kind: 'details', id: citaInicial } : null)
  const { actividades, loading: actividadesLoading, error: actividadesError } = useActividadesInicio(token, section === 'Inicio')

  const [patientDetails, setPatientDetails] = useState(() => ({
    nombre: profile.nombre,
    pseudonym: profile.pseudonimo || '',
    usePseudonym: profile.usar_pseudonimo ?? true,
    goals: profile.metas ?? [],
    ocupacion: profile.ocupacion || '',
    descripcion: profile.descripcion || '',
    telefono: profile.telefono || '',
  }))

  const [avatarTiene, setAvatarTiene] = useState(null)
  const [avatarVersion, setAvatarVersion] = useState(0)

  function cambiarFoto(tieneAvatar) {
    setAvatarTiene(Boolean(tieneAvatar))
    setAvatarVersion(previous => previous + 1)
  }

  const displayedProfile = {
    ...profile,
    nombre: patientDetails.nombre,
    tiene_avatar: avatarTiene ?? profile.tiene_avatar,
  }
  const name = patientDetails.nombre.split(' ')[0]

  const refreshAgenda = useCallback(async (quiet = false) => {
    const requestId = ++agendaRequestId.current

    if (!zone) {
      setAgendaError('Tu navegador no informó una zona horaria IANA.')
      return
    }

    if (!quiet) {
      setAgendaLoading(true)
      setAgendaError('')
    }

    try {
      const [catalog, data] = await Promise.all([
        listSpecialists(token),
        listAppointments(token, zone),
      ])

      if (requestId !== agendaRequestId.current) return

      setSpecialists(catalog.especialistas)
      setAssignmentRequired(Boolean(catalog.asignacion_requerida))
      setAppointments(data.citas)
      return data.citas
    } catch (failure) {
      if (!quiet && requestId === agendaRequestId.current) setAgendaError(failure.message)
    } finally {
      if (!quiet && requestId === agendaRequestId.current) setAgendaLoading(false)
    }
  }, [token, zone])

  useEffect(() => {
    if (section === 'Inicio' || section === 'Agenda') refreshAgenda()
  }, [section, refreshAgenda])

  async function reserve(values) {
    const booked = await bookAppointment(token, values)

    setAppointments(previous => [
      booked,
      ...previous.filter(item => item.id_cita !== booked.id_cita),
    ].slice(0, 100))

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
      nombre: data.nombre,
      pseudonym: data.pseudonimo,
      usePseudonym: data.usar_pseudonimo,
      goals: data.metas ?? [],
      ocupacion: data.ocupacion || '',
      descripcion: data.descripcion || '',
      telefono: data.telefono || '',
    }))
  }

  return (
    <DashboardLayout assistant
      token={token}
      avatarVersion={avatarVersion}
      notifications={<ForumNotifications token={token} />}
      onProfile={() => requestLeave(() => {
        setAgendaDialog(null)
        setSectionDirect('Mi perfil')
      })}
      headerActions={section === 'Agenda' && (
        <button
          className="nura-btn bg-lila-500 text-white shadow-[0_10px_24px_-10px_rgba(106,74,163,.7)] hover:bg-lila-700"
          onClick={() => setAgendaDialog({ kind: 'book' })}
          disabled={agendaLoading || Boolean(agendaError) || !zone}
        >
          <IconPlus size={20} aria-hidden="true" /> Agendar cita
        </button>
      )}
      title={section === 'Inicio'
        ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></>
        : section}
      description={
        section === 'Inicio'
          ? ''
          : section === 'Mi perfil'
            ? 'Tu espacio, tus metas y tu manera de cuidarte.'
            : section === 'Actividades'
              ? 'Explora las disponibles y consulta tus inscripciones.'
              : 'Tu acompañamiento, en un solo lugar.'
      }
      sections={sections}
      active={section}
      onSelect={next => {
        if (next !== section) {
          requestLeave(() => {
            setAgendaDialog(null)
            setSectionDirect(next)
          })
        }
      }}
      profile={displayedProfile}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <section className="relative mb-8 overflow-hidden">
            <p className="text-xl leading-snug text-lila-500">
              Cuídate, aprende y comparte<br />en un solo lugar.
            </p>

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
                onClick={() => {
                  setSection('Agenda')
                  setAgendaDialog({ kind: 'book' })
                }}
              >
                Agendar cita
              </button>
            </div>

            <IconLeaf
              size={120}
              stroke={0.6}
              className="pointer-events-none absolute right-0 top-1/2 hidden -translate-y-1/2 text-lila-300/50 md:block"
              aria-hidden
            />
          </section>

          {/* Tarjeta que presenta al asistente; el botón abre la burbuja flotante. */}
          <section
            aria-labelledby="tarjeta-nuri"
            className="relative mb-8 overflow-hidden rounded-3xl border border-lila-300/40 bg-gradient-to-br from-[#efe7fb] via-white/80 to-[#e6efd9]/70 p-5 shadow-[0_14px_30px_-22px_rgba(106,74,163,.45)] dark:from-[#2d2440] dark:via-[#241d33] dark:to-[#232b22] md:px-7 md:py-6"
          >
            <IconSparkles
              size={110}
              stroke={0.8}
              className="pointer-events-none absolute -bottom-6 right-40 hidden text-lila-300/40 md:block"
              aria-hidden
            />

            <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#b497ea] to-[#6a4aa3] text-white shadow-lg shadow-[#6a4aa3]/30"
                >
                  <IconSparkles size={22} stroke={1.6} />
                </span>

                <div className="max-w-xl">
                  <span className="text-xs font-semibold tracking-[0.11em] text-lila-500">
                    TU ASISTENTE EN NURA
                  </span>
                  <h2 id="tarjeta-nuri" className="text-lg font-medium text-heading">Conoce a Nuri</h2>
                  <p className="mt-1 text-sm leading-snug text-muted">
                    Pregúntale por tus citas, las actividades o tu nutrióloga, y te lleva a la sección que necesites.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={abrirAsistente}
                className="nura-btn shrink-0 self-start bg-lila-500 text-white shadow-[0_10px_24px_-10px_rgba(106,74,163,.7)] hover:bg-lila-700 md:self-center"
              >
                Hablar con Nuri <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>

          <ActividadesInicio
            token={token}
            actividades={actividades}
            loading={actividadesLoading}
            error={actividadesError}
            onVer={() => abrirActividades('Mis actividades')}
            onPagar={abrirPagoActividad}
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
        <PatientAgenda
          assignmentRequired={assignmentRequired}
          appointments={appointments}
          specialists={specialists}
          token={token}
          zone={zone}
          loading={agendaLoading}
          error={agendaError}
          onRefresh={refreshAgenda}
          onBook={reserve}
          dialog={agendaDialog}
          onDialog={setAgendaDialog}
        />
      )}

      {section === 'Actividades' && (
        <ActividadesPaciente
          token={token}
          profile={displayedProfile}
          vista={vistaActividades}
          onVista={cambiarVistaActividades}
          actividadInicial={actividadInicial}
          fichaInicial={fichaInicial}
          pagoInicial={pagoInicial}
          onAbrirListado={() => {
            setActividadInicial(null)
            setFichaInicial(null)
            setPagoInicial(null)

            const url = new URL(window.location.href)
            url.searchParams.delete('actividad')
            url.searchParams.delete('ficha')
            url.searchParams.delete('pago')
            window.history.replaceState({}, '', url.pathname + url.search + url.hash)
          }}
        />
      )}

      {section === 'Comunidad' && <CommunityFeed token={token} />}

      {section === 'Mi perfil' && (
        <PatientProfile
          token={token}
          account={displayedProfile}
          details={patientDetails}
          onSave={guardarPerfil}
          onAvatarChanged={cambiarFoto}
          onAccountDeleted={onLogout}
        />
      )}

      {/* Burbuja del asistente: siempre montada, así conserva la conversación y su lugar al cambiar de pestaña. */}
      <FloatingAssistant
        profile={displayedProfile}
        token={token}
        messages={chatMessages}
        onMessages={setChatMessages}
        destinos={DESTINOS_ASISTENTE}
        onNavigate={setSection}
      />

      <footer className={footerClass}>NURA · Acompañamiento nutricional y psicológico</footer>
    </DashboardLayout>
  )
}
