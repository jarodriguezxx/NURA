import { useCallback, useEffect, useState } from 'react'
import {
  IconActivity,
  IconArrowRight,
  IconCalendarEvent,
  IconChartLine,
  IconHeart,
  IconHome2,
  IconLeaf,
  IconMoon,
  IconPlant2,
  IconPlus,
  IconTarget,
  IconUser,
  IconUsersGroup,
} from '@tabler/icons-react'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import PatientAgenda from '../agenda/PatientAgenda.jsx'
import CommunityFeed from '../comunidad/CommunityFeed.jsx'
import { crearPublicacionesEjemplo } from '../comunidad/comunidadModel.js'
import DiaryHistory from '../diario/DiaryHistory.jsx'
import { crearEntradasEjemplo } from '../diario/diarioModel.js'
import HungerEmotionsDiary from './HungerEmotionsDiary.jsx'
import PatientProfile from '../perfil/PatientProfile.jsx'
import { updateProfile } from '../../../services/perfil.js'
import MisCohoras from '../programas/MisCohoras.jsx'
import { crearEventosEjemplo } from '../programas/programasModel.js'
import { appointmentDate, appointmentTime, isUpcoming, sortedAppointments, specialtyLabel } from '../agenda/agendaModel.js'
import { agendaZone, bookAppointment, listAppointments, listSpecialists } from '../../../services/agenda.js'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Mi seguimiento', icon: IconChartLine },
  { name: 'Mi diario', icon: IconHeart },
  { name: 'Mis citas', icon: IconCalendarEvent },
  { name: 'Mi cohorte', icon: IconPlant2 },
  { name: 'Comunidad', icon: IconUsersGroup },
  { name: 'Mi perfil', icon: IconUser },
]

const eyebrowClass = 'text-xs font-semibold tracking-[0.11em] text-[#617223]'
const cardClass = 'rounded-[26px] border border-[#ECE4E7] bg-white p-6'
const pillClass = 'inline-block rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-[#ECEFDF] text-[#617223]'
const miniIconClass = 'flex size-10 items-center justify-center rounded-[12px] bg-[#ECEFDF] text-[#617223]'
const cardTitleClass = 'mt-5 font-serif text-[19px] font-bold leading-[1.25] text-[#40373C]'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-semibold text-[#581E4B] hover:underline'
const footerClass = 'mt-7 text-center text-xs text-[#796B77]'

function DiaryHome({ entries, onRegister, onHistory }) {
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
          <p className="mt-2 text-sm leading-relaxed text-[#766C72]">{entries.length} {entries.length === 1 ? 'registro' : 'registros'} en tu historial. {registroHoy ? 'Ya registraste hoy; tómate el día con calma.' : 'Hoy puede ser un buen momento para escribir.'}</p>

          <button className={actionClass} onClick={onHistory}>
            Ver mi historial <IconArrowRight size={16} aria-hidden="true" />
          </button>
        </article>
      </div>

    </>
  )
}

export default function Dashboard({ profile, onLogout, token }) {
  const [section, setSection] = useState('Inicio')
  const [appointments, setAppointments] = useState([])
  const [specialists, setSpecialists] = useState([])
  const [agendaLoading, setAgendaLoading] = useState(true)
  const [agendaError, setAgendaError] = useState('')
  const zone = agendaZone()
  const [agendaDialog, setAgendaDialog] = useState(null)
  const [diaryView, setDiaryView] = useState('inicio')
  const [entries, setEntries] = useState(crearEntradasEjemplo)
  const [publicaciones, setPublicaciones] = useState(crearPublicacionesEjemplo)
  const [eventos, setEventos] = useState(crearEventosEjemplo)
  const [patientDetails, setPatientDetails] = useState(() => ({
    nombre: profile.nombre, pseudonym: profile.pseudonimo || '', usePseudonym: profile.usar_pseudonimo ?? true,
    goals: profile.metas ?? [], ocupacion: profile.ocupacion || '', descripcion: profile.descripcion || '',
    telefono: profile.telefono || '',
  }))
  const displayedProfile = { ...profile, nombre: patientDetails.nombre }
  const name = patientDetails.nombre.split(' ')[0]
  const nextAppointment = sortedAppointments(appointments).find(isUpcoming)
  const nextSpecialist = specialists.find(item => item.id_especialista === nextAppointment?.id_especialista)

  const refreshAgenda = useCallback(async () => {
    if (!zone) { setAgendaError('Tu navegador no informó una zona horaria IANA.'); return }
    setAgendaLoading(true)
    setAgendaError('')
    try {
      const [catalog, data] = await Promise.all([listSpecialists(token), listAppointments(token, zone)])
      setSpecialists(catalog.especialistas)
      setAppointments(data.citas)
      return data.citas
    } catch (failure) {
      setAgendaError(failure.message)
    } finally { setAgendaLoading(false) }
  }, [token, zone])

  useEffect(() => {
    if (section === 'Inicio' || section === 'Mis citas') refreshAgenda()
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
      subtitle="Tu bienestar, acompañado."
      tag="MI ESPACIO DE BIENESTAR"

      headerActions={section === 'Mis citas' && (
        <button className="agenda-primary" onClick={() => setAgendaDialog({ kind: 'book' })} disabled={agendaLoading || Boolean(agendaError) || !zone}>
          <IconPlus size={20} aria-hidden="true" /> Agendar cita
        </button>
      )}
      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section}
      description={
        section === 'Inicio'
          ? 'Cada pequeño paso cuenta. Este es tu espacio para cuidar de ti.'
          : section === 'Mi perfil' ? 'Tu espacio, tus metas y tu manera de cuidarte.' : 'Tu acompañamiento, en un solo lugar.'
      }
      sections={sections}
      active={section}
      onSelect={(next) => { setAgendaDialog(null); setDiaryView('inicio'); setSection(next) }}
      profile={displayedProfile}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconCalendarEvent size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Próxima cita</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">{agendaLoading ? 'Cargando…' : agendaError ? 'Agenda no disponible' : nextAppointment ? `${appointmentDate(nextAppointment)} · ${appointmentTime(nextAppointment)}` : 'Sin próximas citas'}</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">{agendaError || (nextAppointment ? `${nextSpecialist ? specialtyLabel(nextSpecialist.especialidad) : 'Consulta'} · ${nextSpecialist?.nombre || 'Especialista no disponible'} · ${nextAppointment.modalidad === 'virtual' ? 'En línea' : 'Presencial'}` : 'Consulta tu agenda o reserva una cita.')}</p>
              <button className={actionClass} onClick={() => setSection('Mis citas')}>
                Ver cita <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconTarget size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Meta semanal</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">3 de 5 días</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Completar tu registro de bienestar.</p>
              <progress
                aria-label="Progreso de la meta semanal"
                value="3"
                max="5"
                className="mt-3 h-2.5 w-full accent-[#581E4B]"
              />

            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconActivity size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Estado del seguimiento</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">En progreso</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Tu plan de acompañamiento está activo.</p>
              <span className={pillClass + ' mt-3'}>Seguimiento semanal</span>
              <button className={actionClass + ' self-start'} onClick={() => setSection('Mi seguimiento')}>
                Ver seguimiento <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
          </div>
          <section className="mt-7 flex items-center justify-between gap-6 rounded-[32px] bg-[#EEE9E8] p-6 lg:p-8">
            <div>
              <span className={eyebrowClass}>A TU RITMO</span>
              <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight text-[#581E4B]">Un paso a la vez.</h2>
              <p className="text-sm leading-relaxed text-[#796B77]">
                Consulta tus citas y conoce tus metas desde el menú. Aquí encontrarás tu espacio
                personal.
              </p>
            </div>
            <IconPlant2 className="hidden h-24 w-24 shrink-0 text-[#7A426E]/50 lg:block" aria-hidden />
          </section>
        </>
      )}
      {section === 'Mi seguimiento' && (
        <div className="space-y-6">
          <section aria-labelledby="plan-title" className="relative overflow-hidden rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8">
            <div className="relative z-10 max-w-2xl">
              <span className={pillClass}>Mi plan</span>
              <h2 id="plan-title" className="mt-4 font-serif text-3xl font-semibold leading-tight text-[#581E4B] sm:text-4xl">Mi plan de acompañamiento</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#6F636B]">Un camino pensado para ti, con pequeños pasos que cuidan tu relación con la alimentación y contigo.</p>
              <div className="mt-6 border-l-2 border-[#7A426E]/40 pl-4">
                <p className={eyebrowClass}>MI OBJETIVO PERSONAL</p>
                <p className="mt-2 font-serif text-xl leading-relaxed text-[#40373C]">Escuchar mi cuerpo y vivir mis comidas con más calma.</p>
              </div>
            </div>
            <IconPlant2 size={180} stroke={1} className="pointer-events-none absolute -bottom-8 -right-8 text-[#7A426E]/10" aria-hidden="true" />
          </section>

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-6">
              <section aria-labelledby="recommendations-title">
                <p className={eyebrowClass}>A TU RITMO</p>
                <h3 id="recommendations-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">Esta semana, empieza por ti</h3>
                <p className="mt-2 text-sm leading-6 text-[#766C72]">Ideas ilustrativas de cómo se verá tu acompañamiento.</p>
                <div className="mt-5 grid gap-4 md:grid-cols-3">
                  {[
                    { title: 'Alimentación', icon: IconLeaf, subtitle: 'Una pausa para escucharte', text: 'Antes de una comida, dedica un momento a reconocer cómo te sientes.', tone: 'bg-[#EAF0D8] text-[#617223]' },
                    { title: 'Emociones', icon: IconHeart, subtitle: 'Dale espacio a lo que sientes', text: 'Ponle nombre a una emoción de tu día, sin intentar calificarla.', tone: 'bg-[#F2E9EF] text-[#7A426E]' },
                    { title: 'Descanso', icon: IconMoon, subtitle: 'Un cierre amable para tu día', text: 'Imagina un pequeño ritual de calma que te gustaría disfrutar por la noche.', tone: 'bg-[#EEEAF5] text-[#706080]' },
                  ].map(({ title, icon: Icon, subtitle, text, tone }) => (
                    <article key={title} className="rounded-[24px] border border-[#ECE4E7] bg-white p-5">
                      <span className={'inline-flex size-10 items-center justify-center rounded-xl ' + tone}><Icon size={20} stroke={1.5} aria-hidden="true" /></span>
                      <p className="mt-4 text-xs font-semibold text-[#796B77]">{title}</p>
                      <h4 className="mt-2 font-serif text-lg font-semibold leading-snug text-[#40373C]">{subtitle}</h4>
                      <p className="mt-3 text-sm leading-6 text-[#766C72]">{text}</p>
                    </article>
                  ))}
                </div>
              </section>

              <section aria-labelledby="goals-title" className={cardClass}>
                <div className="flex items-center gap-3">
                  <span className={miniIconClass}><IconTarget size={20} aria-hidden="true" /></span>
                  <h3 id="goals-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Pequeñas metas, a mi ritmo</h3>
                </div>
                <p className="mt-3 text-sm leading-6 text-[#766C72]">No necesitas hacerlo todo. Cada momento de atención cuenta.</p>
                <ul className="mt-5 divide-y divide-[#ECE4E7]">
                  {[
                    ['01', 'Comer con más calma', 'Elegir una comida para disfrutar sin prisa.'],
                    ['02', 'Reconocer mis señales de hambre', 'Observar qué me dice mi cuerpo antes de comer.'],
                    ['03', 'Hablarme con amabilidad', 'Encontrar una frase de apoyo para un día difícil.'],
                  ].map(([number, title, text]) => (
                    <li key={number} className="flex items-start gap-4 py-4">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F5F4EA] text-xs font-semibold text-[#617223]">{number}</span>
                      <div><h4 className="text-sm font-semibold text-[#40373C]">{title}</h4><p className="mt-1 text-sm leading-6 text-[#766C72]">{text}</p></div>
                    </li>
                  ))}
                </ul>

              </section>

              <section className="rounded-[28px] bg-[#EAF0D8] p-6 sm:p-7">
                <IconHeart size={24} stroke={1.5} className="text-[#617223]" aria-hidden="true" />
                <h3 className="mt-3 font-serif text-2xl font-semibold text-[#40373C]">Un momento para conectar contigo</h3>
                <p className="mt-3 max-w-xl text-sm leading-6 text-[#526020]">Tu diario es un espacio para observar cómo te sientes antes y después de comer, sin juicios.</p>
                <button type="button" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#581E4B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#7A426E] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#581E4B]" onClick={() => setSection('Mi diario')}>
                  Abrir mi diario <IconArrowRight size={17} aria-hidden="true" />
                </button>
                <p className="mt-3 text-xs leading-5 text-[#526020]">Puedes explorar el diseño; tus respuestas todavía no se guardan.</p>
              </section>
            </div>

            <aside className="space-y-5" aria-label="Equipo y próxima revisión">
              <section className={cardClass}>
                <p className={eyebrowClass}>NO ESTÁS SOLA</p>
                <h3 className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">Tu equipo te acompaña</h3>
                <div className="mt-5 space-y-5">
                  {[
                    { initials: 'AR', name: 'Dra. Andrea Ruiz', role: 'Nutrición', color: 'bg-[#EAF0D8] text-[#617223]' },
                    { initials: 'LM', name: 'Lic. Laura Méndez', role: 'Psicología', color: 'bg-[#F2E9EF] text-[#7A426E]' },
                  ].map(({ initials, name: professionalName, role, color }) => (
                    <div key={role} className="flex items-center gap-3">
                      <span aria-hidden="true" className={'flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-semibold ' + color}>{initials}</span>
                      <div><h4 className="text-sm font-semibold text-[#40373C]">{professionalName}</h4><p className="mt-1 text-xs text-[#766C72]">{role}</p></div>
                    </div>
                  ))}
                </div>

              </section>

              <section className={cardClass}>
                <span className={miniIconClass}><IconCalendarEvent size={20} aria-hidden="true" /></span>
                <h3 className="mt-4 font-serif text-xl font-semibold text-[#581E4B]">Próxima revisión</h3>
                <p className="mt-3 text-lg font-semibold text-[#40373C]">{agendaLoading ? 'Cargando…' : agendaError ? 'Agenda no disponible' : nextAppointment ? `${appointmentDate(nextAppointment)} · ${appointmentTime(nextAppointment)}` : 'Sin próxima cita'}</p>
                <p className="mt-2 text-sm leading-6 text-[#766C72]">{agendaError || (nextAppointment ? `${nextSpecialist?.nombre || 'Especialista no disponible'} · ${nextAppointment.modalidad === 'virtual' ? 'En línea' : 'Presencial'}` : 'Consulta Mis citas para reservar.')}</p>
              </section>

              <div className="px-3 py-2">
                <IconPlant2 size={25} stroke={1.5} className="text-[#7A426E]" aria-hidden="true" />
                <p className="mt-3 font-serif text-lg italic leading-relaxed text-[#7A426E]">“Tu proceso no tiene que ser perfecto para ser valioso.”</p>
              </div>
            </aside>
          </div>

        </div>
      )}
      {section === 'Mi diario' && (
        diaryView === 'registro'
          ? <HungerEmotionsDiary
              onBack={() => setDiaryView('inicio')}
              onSaved={entrada => setEntries(previous => [entrada, ...previous])}
              onViewHistory={() => setDiaryView('historial')}
            />
          : diaryView === 'historial'
            ? <DiaryHistory entries={entries} onBack={() => setDiaryView('inicio')} onNew={() => setDiaryView('registro')} />
            : <DiaryHome entries={entries} onRegister={() => setDiaryView('registro')} onHistory={() => setDiaryView('historial')} />
      )}
      {section === 'Mis citas' && (
        <PatientAgenda appointments={appointments} specialists={specialists} token={token} zone={zone} loading={agendaLoading} error={agendaError} onRefresh={refreshAgenda} onBook={reserve} dialog={agendaDialog} onDialog={setAgendaDialog} />
      )}
      {section === 'Mi cohorte' && (
        <MisCohoras
          events={eventos}
          onChangeEvents={setEventos}
          onAgendar={() => { setSection('Mis citas'); setAgendaDialog({ kind: 'book' }) }}
        />
      )}
      {section === 'Comunidad' && (
        <CommunityFeed
          publications={publicaciones}
          onChange={setPublicaciones}
          author={{
            nombre: displayedProfile.nombre,
            aliasReferido: patientDetails.usePseudonym ? patientDetails.pseudonym || displayedProfile.nombre : displayedProfile.nombre,
          }}
        />
      )}
      {section === 'Mi perfil' && (
        <PatientProfile token={token} account={profile} details={patientDetails} onSave={guardarPerfil} onAccountDeleted={onLogout} />
      )}
      <footer className={footerClass}>NURA · Acompañamiento nutricional y psicológico</footer>
    </DashboardLayout>
  )
}
