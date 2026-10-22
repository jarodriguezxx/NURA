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
  IconSchool,
  IconStar,
  IconSun,
  IconTarget,
  IconUser,
  IconUsersGroup,
} from '@tabler/icons-react'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import PatientAgenda from '../agenda/PatientAgenda.jsx'
import { createExampleAppointments } from '../agenda/agendaModel.js'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Mi seguimiento', icon: IconChartLine },
  { name: 'Mis citas', icon: IconCalendarEvent },
  { name: 'Cursos', icon: IconSchool },
  { name: 'Comunidad', icon: IconUsersGroup },
  { name: 'Mi perfil', icon: IconUser },
]

const eyebrowClass = 'text-xs font-semibold tracking-[0.11em] text-[#617223]'
const cardClass = 'rounded-[26px] border border-[#ECE4E7] bg-white p-6'
const pillClass = 'inline-block rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-[#ECEFDF] text-[#617223]'
const miniIconClass = 'flex size-10 items-center justify-center rounded-[12px] bg-[#ECEFDF] text-[#617223]'
const cardTitleClass = 'mt-5 font-serif text-[19px] font-bold leading-[1.25] text-[#40373C]'
const miniTitleClass = 'mt-4 font-serif text-[17px] font-bold leading-[1.25] text-[#40373C]'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-semibold text-[#581E4B] hover:underline'
const demoNoteClass = 'mt-5 text-[11px] leading-relaxed text-[#766C72]'
const footerClass = 'mt-7 text-center text-xs text-[#796B77]'

export default function Dashboard({ profile, health, onLogout }) {
  const [section, setSection] = useState('Inicio')
  const [appointments, setAppointments] = useState(createExampleAppointments)
  const [agendaDialog, setAgendaDialog] = useState(null)
  const name = profile.nombre.split(' ')[0]
  return (
    <DashboardLayout
      subtitle="Tu bienestar, acompañado."
      tag="MI ESPACIO DE BIENESTAR"
      status={section === 'Mis citas' ? null : `React activo · ${health.backend} conectado · Perfil autorizado con JWT`}
      headerActions={section === 'Mis citas' && (
        <button className="agenda-primary" onClick={() => setAgendaDialog({ kind: 'book' })}>
          <IconPlus size={20} aria-hidden="true" /> Agendar cita
        </button>
      )}
      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section}
      description={
        section === 'Inicio'
          ? 'Cada pequeño paso cuenta. Este es tu espacio para cuidar de ti.'
          : 'Tu acompañamiento, en un solo lugar.'
      }
      sections={sections}
      active={section}
      onSelect={(next) => { setAgendaDialog(null); setSection(next) }}
      profile={profile}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconCalendarEvent size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Próxima cita</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">Jueves · 10:00</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                Consulta de nutrición
                <br />
                Dra. Andrea Ruiz · En línea
              </p>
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
              <small className="mt-2 block text-[11px] leading-relaxed text-[#766C72]">
                60 % de tu meta de ejemplo
              </small>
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
                Consulta tus citas y conoce tus metas desde el menú. Este prototipo muestra cómo será tu espacio
                personal.
              </p>
            </div>
            <IconPlant2 className="hidden h-24 w-24 shrink-0 text-[#7A426E]/50 lg:block" aria-hidden />
          </section>
        </>
      )}
      {section === 'Mi seguimiento' && (
        <section className={cardClass + ' max-w-[650px]'}>
          <span className={pillClass}>En progreso · Ejemplo</span>
          <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">Registro de bienestar</h2>
          <p className="mt-2 leading-relaxed text-[#766C72]">Meta semanal: completar tu registro durante 5 días.</p>
          <progress aria-label="Progreso de ejemplo" value="3" max="5" className="h-2.5 w-full accent-[#581E4B]" />
          <p className="mt-2 leading-relaxed text-[#766C72]">3 de 5 días · 60 %</p>
          <small className="mt-2 block leading-relaxed text-[#766C72]">
            El avance es ilustrativo; todavía no se guardan registros.
          </small>
        </section>
      )}
      {section === 'Mis citas' && (
        <PatientAgenda appointments={appointments} onChange={setAppointments} dialog={agendaDialog} onDialog={setAgendaDialog} />
      )}
      {section === 'Cursos' && (
        <>
          <section className={cardClass + ' max-w-[650px]'}>
            <span className={pillClass}>Próximamente · Ejemplo</span>
            <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">Cursos de bienestar</h2>
            <p className="mt-2 leading-relaxed text-[#766C72]">
              Cursos cortos para nutrir mente y cuerpo, sin prisa y a tu ritmo.
            </p>
          </section>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconLeaf size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Alimentación consciente</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                Aprende a escuchar las señales de tu cuerpo sin cuentas ni culpas.
              </p>
            </article>
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconMoon size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Higiene del sueño</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                Rutinas amables para descansar mejor y cuidar tu energía.
              </p>
            </article>
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconHeart size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Autocompasión sin espejos</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                Prácticas diarias para tratarte con la misma amabilidad que a los demás.
              </p>
            </article>
          </div>
          <p className={demoNoteClass}>
            Los cursos todavía no están habilitados en esta demo; los títulos y descripciones son ilustrativos.
          </p>
        </>
      )}
      {section === 'Comunidad' && (
        <>
          <section className={cardClass + ' max-w-[650px]'}>
            <span className={pillClass}>Próximamente · Ejemplo</span>
            <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">Comunidad NURA</h2>
            <p className="mt-2 leading-relaxed text-[#766C72]">
              Un espacio de acompañamiento entre personas que también aprenden a cuidarse.
            </p>
          </section>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconUsersGroup size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Círculos de conversación</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                Encuentros pequeños en línea para compartir tu camino sin juicios.
              </p>
            </article>
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconSun size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Retos amables del mes</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                Pequeñas invitaciones de bienestar para hacer en comunidad.
              </p>
            </article>
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconStar size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Historias que inspiran</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                Testimonios de personas que avanzan paso a paso hacia su bienestar.
              </p>
            </article>
          </div>
          <p className={demoNoteClass}>
            La comunidad todavía no está habilitada en esta demo; los espacios son ilustrativos.
          </p>
        </>
      )}
      {section === 'Mi perfil' && (
        <section className={cardClass + ' max-w-[650px]'}>
          <h2 className="font-serif text-[28px] font-semibold text-[#581E4B]">Datos de tu cuenta</h2>
          <dl>
            <dt className="mt-5 text-[13px] font-semibold text-[#766C72]">Nombre</dt>
            <dd className="mt-1.5 font-semibold break-words">{profile.nombre}</dd>
            <dt className="mt-5 text-[13px] font-semibold text-[#766C72]">Correo electrónico</dt>
            <dd className="mt-1.5 font-semibold break-words">{profile.correo}</dd>
            <dt className="mt-5 text-[13px] font-semibold text-[#766C72]">Rol</dt>
            <dd className="mt-1.5 font-semibold break-words">{profile.rol}</dd>
          </dl>
          <p className="mt-3 text-sm leading-relaxed text-[#766C72]">
            Estos datos provienen de tu perfil autenticado.
          </p>
        </section>
      )}
      <footer className={footerClass}>NURA · Acompañamiento nutricional y psicológico</footer>
    </DashboardLayout>
  )
}
