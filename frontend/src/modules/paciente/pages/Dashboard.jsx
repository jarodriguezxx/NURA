import { useState } from 'react'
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
import { createExampleAppointments } from '../agenda/agendaModel.js'
import { IconBarbell, IconBrain } from '@tabler/icons-react'
import { CURSOS, MIS_COHORTES } from '../programas/programasModel.js'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda', icon: IconCalendarEvent },
  { name: 'Diario', icon: IconHeart },
  { name: 'Foros', icon: IconUsersGroup },
  { name: 'Mis actividades', icon: IconPlant2 },
]

import { eyebrow as eyebrowClass, pill as pillClass } from '../../../components/ui.js'

const cardClass = 'nura-card p-6'
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'
const miniIconClass = 'flex size-10 items-center justify-center rounded-[12px] bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'
const cardTitleClass = 'mt-5 text-[19px] font-medium leading-[1.25] text-ink'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-medium text-lila-500 hover:underline'
const footerClass = 'mt-10 text-center text-xs text-muted'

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
  const [appointments, setAppointments] = useState(createExampleAppointments)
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

  const tonos = ['nura-card--lila', 'nura-card--salvia', 'nura-card--rosa']
  const iconosCurso = [IconLeaf, IconBrain, IconBarbell]
  const tusCursos = MIS_COHORTES.flatMap(c => c.cursos.map(id => ({
    id, titulo: CURSOS[id].titulo,
    hechas: c.leccionesCompletadas[id] || 0, total: CURSOS[id].lecciones.length,
  }))).slice(0, 3)

  return (
    <DashboardLayout
    onProfile={() => { setAgendaDialog(null); setDiaryView('inicio'); setSection('Mi perfil') }}


      headerActions={section === 'Mis citas' && (
        <button className="agenda-primary" onClick={() => setAgendaDialog({ kind: 'book' })}>
          <IconPlus size={20} aria-hidden="true" /> Agendar cita
        </button>
      )}
      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section}
      description={
        section === 'Inicio'
          ? ''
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
    <section className="relative mb-8 overflow-hidden">
      <p className="text-xl leading-snug text-lila-500">Cuídate, aprende y comparte<br />en un solo lugar.</p>
      <button type="button" className="nura-btn nura-btn-soft mt-6" onClick={() => setSection('Mi cohorte')}>
        Explorar cursos <IconArrowRight size={16} aria-hidden="true" />
      </button>
      <IconLeaf size={220} stroke={0.6} className="pointer-events-none absolute -top-10 right-0 hidden text-lila-300/50 md:block" aria-hidden />
    </section>

    <section aria-labelledby="tus-cursos" className="mb-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="tus-cursos" className="text-lg font-medium text-ink">Tus Actividades</h2>
        <button type="button" className="text-xs text-muted hover:underline" onClick={() => setSection('Mi cohorte')}>Ver todos →</button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {tusCursos.map((c, i) => {
          const Icon = iconosCurso[i % 3]
          return (
            <button key={c.id} type="button" onClick={() => setSection('Mi cohorte')}
              className={'nura-card ' + tonos[i % 3] + ' relative overflow-hidden p-5 text-left transition hover:-translate-y-0.5'}>
              <Icon size={96} stroke={1} className="absolute -bottom-3 -right-2 text-ink/10" aria-hidden />
              <p className="max-w-[70%] text-[15px] font-medium text-ink">{c.titulo}</p>
              <p className="mt-4 text-xs text-muted">{c.hechas > 0 ? `Avanza ${Math.round(c.hechas / c.total * 100)}%` : 'Comienza ahora'}</p>
              <div className="nura-progress mt-2 max-w-[70%]"><span style={{ width: `${c.hechas / c.total * 100}%` }} /></div>
            </button>
          )
        })}
      </div>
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
     {/* {section === 'Mi seguimiento' && (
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
                <p className="mt-3 text-lg font-semibold text-[#40373C]">Jueves · 10:00</p>
                <p className="mt-2 text-sm leading-6 text-[#766C72]">Un espacio para conversar sobre cómo te has sentido y ajustar tus próximos pasos.</p>
                <span className={pillClass + ' mt-4'}>En línea</span>
              </section>

              <div className="px-3 py-2">
                <IconPlant2 size={25} stroke={1.5} className="text-[#7A426E]" aria-hidden="true" />
                <p className="mt-3 font-serif text-lg italic leading-relaxed text-[#7A426E]">“Tu proceso no tiene que ser perfecto para ser valioso.”</p>
              </div>
            </aside>
          </div>

        </div>
      )}*/}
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
        <PatientAgenda appointments={appointments} onChange={setAppointments} dialog={agendaDialog} onDialog={setAgendaDialog} />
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
