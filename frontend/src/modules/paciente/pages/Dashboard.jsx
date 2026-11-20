import { useCallback, useEffect, useState } from 'react'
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
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import { pill as pillClass } from '../../../components/ui.js'
import PatientAgenda from '../agenda/PatientAgenda.jsx'
import CommunityFeed from '../comunidad/CommunityFeed.jsx'
import DiarySection from '../diario/DiarySection.jsx'
import PatientProfile from '../perfil/PatientProfile.jsx'
import { updateProfile } from '../../../services/perfil.js'
import MisTalleres from '../talleres/MisTalleres.jsx'
import UpcomingActivities from '../actividades/UpcomingActivities.jsx'
import { agendaZone, bookAppointment, listAppointments, listSpecialists } from '../../../services/agenda.js'
import ChatAssistant from '../../chatbot/ChatAssistant.jsx'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda', icon: IconCalendarEvent },
  { name: 'Diario', icon: IconHeart },
  { name: 'Comunidad', icon: IconUsersGroup },
  { name: 'Actividades próximas', icon: IconCalendarEvent },
  { name: 'Mis actividades', icon: IconSchool },
  { name: 'Asistente', icon: IconSparkles },
]

const cardClass = 'nura-card p-6'
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'
const cardTitleClass = 'mt-5 text-[19px] font-medium leading-[1.25] text-ink'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-medium text-lila-500 hover:underline'
const footerClass = 'mt-10 text-center text-xs text-muted'

function DiaryHome({ entries, total, onRegister, onHistory }) {
  const hoy = new Date()
  const keyOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const registroHoy = entries.some(entry => entry.fecha.startsWith(keyOf(hoy)))
  return (
    <>
      <section className="relative overflow-hidden rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8">
        <div className="relative z-10 max-w-2xl">
          <span className={pillClass}>Mi diario</span>
          <h2 className="mt-4 font-serif text-3xl font-semibold leading-tight text-[#581E4B] sm:text-4xl">Escuchar mi día, un momento a la vez.</h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#6F636B]">
            Registra cómo te sientes antes, durante y después de comer. Sin conteos, sin juicios: solo la amabilidad de observarte.
          </p>
        </div>
        <IconHeart size={160} stroke={1} className="pointer-events-none absolute -bottom-6 -right-6 text-[#7A426E]/10" aria-hidden />
      </section>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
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
          <p className="mt-2 text-sm leading-relaxed text-[#766C72]">{total} {total === 1 ? 'registro' : 'registros'} en tu historial. {registroHoy ? 'Ya registraste hoy; tómate el día con calma.' : 'Hoy puede ser un buen momento para escribir.'}</p>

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
  const [section, setSectionDirect] = useState(actividadInicial ? 'Mis actividades' : 'Inicio')
  function setSection(next) { requestLeave(() => setSectionDirect(next)) }
  const [appointments, setAppointments] = useState([])
  const [specialists, setSpecialists] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [agendaLoading, setAgendaLoading] = useState(true)
  const [agendaError, setAgendaError] = useState('')
  const zone = agendaZone()
  const [agendaDialog, setAgendaDialog] = useState(null)
  const [patientDetails, setPatientDetails] = useState(() => ({
    nombre: profile.nombre, pseudonym: profile.pseudonimo || '', usePseudonym: profile.usar_pseudonimo ?? true,
    goals: profile.metas ?? [], ocupacion: profile.ocupacion || '', descripcion: profile.descripcion || '',
    telefono: profile.telefono || '',
  }))
  const displayedProfile = { ...profile, nombre: patientDetails.nombre }
  const name = patientDetails.nombre.split(' ')[0]

  const refreshAgenda = useCallback(async (quiet = false) => {
    if (!zone) { setAgendaError('Tu navegador no informó una zona horaria IANA.'); return }
    if (quiet !== true) {
      setAgendaLoading(true)
      setAgendaError('')
    }
    try {
      const [catalog, data] = await Promise.all([listSpecialists(token), listAppointments(token, zone)])
      setSpecialists(catalog.especialistas)
      setAppointments(data.citas)
      setAgendaError('')
      return data.citas
    } catch (failure) {
      if (quiet !== true) setAgendaError(failure.message)
    } finally { if (quiet !== true) setAgendaLoading(false) }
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
    <DashboardLayout
      onProfile={() => requestLeave(() => { setAgendaDialog(null); setSectionDirect('Mi perfil') })}

      headerActions={section === 'Agenda' && (
        <button className="agenda-primary" onClick={() => setAgendaDialog({ kind: 'book' })} disabled={agendaLoading || Boolean(agendaError) || !zone}>
          <IconPlus size={20} aria-hidden="true" /> Agendar cita
        </button>
      )}
      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section}
      description={
        section === 'Inicio'
          ? ''
          : section === 'Mi perfil' ? 'Tu espacio, tus metas y tu manera de cuidarte.'
            : section === 'Mis actividades' ? 'Consulta tus inscripciones, materiales y evidencias.'
              : section === 'Asistente' ? 'Pregunta con tus propias palabras y te respondo con tu información en NURA.'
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
            <button type="button" className="nura-btn nura-btn-soft mt-6" onClick={() => setSection('Actividades próximas')}>
              Explorar actividades <IconArrowRight size={16} aria-hidden="true" />
            </button>
            <IconLeaf size={220} stroke={0.6} className="pointer-events-none absolute -top-10 right-0 hidden text-lila-300/50 md:block" aria-hidden />
          </section>

          <div className="flex justify-center">
            <button
              type="button"
              className="nura-btn bg-lila-500 text-white shadow-[0_10px_24px_-10px_rgba(106,74,163,.7)] hover:bg-lila-700"
              onClick={() => { setSection('Agenda'); setAgendaDialog({ kind: 'book' }) }}
            >
              Agendar cita
            </button>
          </div>
        </>
      )}

      {section === 'Diario' && <DiarySection token={token} Home={DiaryHome} />}
      {section === 'Agenda' && (
        <PatientAgenda appointments={appointments} specialists={specialists} token={token} zone={zone} loading={agendaLoading} error={agendaError} onRefresh={refreshAgenda} onBook={reserve} dialog={agendaDialog} onDialog={setAgendaDialog} />
      )}
      {section === 'Actividades próximas' && (
        <UpcomingActivities token={token} profile={displayedProfile} onMyActivities={() => setSection('Mis actividades')} />
      )}
      {section === 'Mis actividades' && (
        <MisTalleres token={token} actividadInicial={actividadInicial}
          onExplore={() => setSection('Actividades próximas')}
          onAbrirListado={() => {
            setActividadInicial(null)
            const url = new URL(window.location.href)
            url.searchParams.delete('actividad')
            window.history.replaceState({}, '', url.pathname + url.search + url.hash)
          }} />
      )}
      {section === 'Comunidad' && (
        <CommunityFeed token={token} />
      )}
      {section === 'Mi perfil' && (
        <PatientProfile token={token} account={profile} details={patientDetails} onSave={guardarPerfil} onAccountDeleted={onLogout} />
      )}
      {section === 'Asistente' && (
        <ChatAssistant profile={displayedProfile} messages={chatMessages} onMessages={setChatMessages} />
      )}
      <footer className={footerClass}>NURA · Acompañamiento nutricional y psicológico</footer>
    </DashboardLayout>
  )
}