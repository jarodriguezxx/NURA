import { useState } from 'react'
import {
  IconArrowRight,
  IconCalendarEvent,
  IconChartBar,
  IconClock,
  IconFolders,
  IconHeart,
  IconHome2,
  IconLeaf,
  IconMoon,
  IconPlant2,
  IconSchool,
  IconShieldCheck,
  IconUser,
} from '@tabler/icons-react'
import DashboardLayout from '../../../components/DashboardLayout.jsx'

const sections = [
  { name: 'Inicio', icon: IconHome2 },
  { name: 'Agenda y Citas', icon: IconCalendarEvent },
  { name: 'Pacientes y expedientes', icon: IconFolders },
  { name: 'Cursos', icon: IconSchool },
  { name: 'Comunidad', icon: IconShieldCheck },
  { name: 'Estadísticas', icon: IconChartBar },
  { name: 'Perfil', icon: IconUser },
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
const disabledActionClass =
  'rounded-[10px] border border-[#D6CDD3] px-3 py-2 text-xs font-semibold text-[#40373C] opacity-60'
const noteLabelClass = 'text-[10px] font-semibold tracking-[0.12em] text-[#617223]'

const agendaSemana = [
  { cuando: 'Jueves · 10:00', paciente: 'P-03', modalidad: 'En línea', estado: 'Confirmada' },
  { cuando: 'Jueves · 11:30', paciente: 'P-05', modalidad: 'Presencial', estado: 'Confirmada' },
  { cuando: 'Viernes · 09:00', paciente: 'P-01', modalidad: 'En línea', estado: 'Pendiente' },
]

const pacientesDemo = [
  { clave: 'P-01', nombre: 'Clara M.', cohorte: 'Cohorte 4' },
  { clave: 'P-03', nombre: 'Diego S.', cohorte: 'Cohorte 4' },
  { clave: 'P-05', nombre: 'Amy T.', cohorte: 'Cohorte 4' },
]

const reportesDemo = [
  { texto: '“Hoy me costó más seguir el plan, pero sigo intentando con calma.”', autor: 'P-05 · Cohorte 4' },
  { texto: '“Comparta un recurso externo que ayuda a dormir mejor.”', autor: 'P-02 · Cohorte 4' },
  { texto: '“Mi avance semanal y una celebración pequeña con el grupo.”', autor: 'P-03 · Cohorte 4' },
]

export default function ProfessionalDashboard({ profile, health, onLogout }) {
  const [section, setSection] = useState('Inicio')
  const name = profile.nombre.split(' ')[0]
  return (
    <DashboardLayout
      subtitle="Tu panel profesional."
      tag="PANEL PROFESIONAL"
      status={`React activo · ${health.backend} conectado · Perfil autorizado con JWT`}
      title={section === 'Inicio' ? <>Hola, <em className="font-normal not-italic text-[#7A426E]">{name}.</em></> : section}
      description={
        section === 'Inicio'
          ? 'Tu agenda, tu cohorte y la moderación, en un vistazo.'
          : 'Tu acompañamiento profesional, en un solo lugar.'
      }
      sections={sections}
      active={section}
      onSelect={setSection}
      profile={profile}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconCalendarEvent size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Citas de hoy</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">3 citas</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                Jueves con P-03 y P-05; viernes con P-01.
              </p>
              <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                Ver agenda <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconClock size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Solicitudes pendientes</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">2 solicitudes</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Citas por confirmar o reagendar.</p>
              <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                Revisar agenda <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconShieldCheck size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Publicaciones reportadas</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">3 publicaciones</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                Esperando tu decisión en el muro de la cohorte.
              </p>
              <button className={actionClass} onClick={() => setSection('Comunidad')}>
                Ver comunidad <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
          </div>
          <section className="mt-7 flex items-center justify-between gap-6 rounded-[32px] bg-[#EEE9E8] p-6 lg:p-8">
            <div>
              <span className={eyebrowClass}>TU COHORTE</span>
              <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight text-[#581E4B]">Módulo 2 · Semana 3</h2>
              <p className="text-sm leading-relaxed text-[#796B77]">
                9 de 10 personas con actividad esta semana en tu cohorte.
              </p>
              <progress aria-label="Actividad de la cohorte" value="9" max="10" className="mt-3 h-2.5 w-full accent-[#581E4B]" />
            </div>
            <IconPlant2 className="hidden h-24 w-24 shrink-0 text-[#7A426E]/50 lg:block" aria-hidden />
          </section>
          <p className={demoNoteClass}>El avance del grupo es ilustrativo; el seguimiento real del programa todavía no está conectado.</p>
        </>
      )}
      {section === 'Agenda y Citas' && (
        <section className={cardClass + ' max-w-[720px]'}>
          <span className={pillClass}>Semana activa · Ejemplo</span>
          <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">Mi semana de consultas</h2>
          <div className="mt-5 grid gap-3">
            {agendaSemana.map(({ cuando, paciente, modalidad, estado }) => (
              <div
                key={cuando}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#ECE4E7] bg-[#FCFAF2] p-3"
              >
                <div>
                  <strong className="text-sm text-[#40373C]">{cuando}</strong>
                  <small className="block text-[11px] text-[#766C72]">
                    {paciente} · {modalidad}
                  </small>
                </div>
                <span className={pillClass}>{estado}</span>
              </div>
            ))}
          </div>
          <small className={demoNoteClass}>
            La edición de horarios, confirmaciones y sindicación de citas está próximamente; las citas son ilustrativas.
          </small>
        </section>
      )}
      {section === 'Pacientes y expedientes' && (
        <>
          <section className={cardClass + ' max-w-[720px]'}>
            <span className={pillClass}>Expediente · Ejemplo</span>
            <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">P-01 · Clara M.</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
              Participante activa del programa de 4 semanas.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className={pillClass}>Notas de nutrición</span>
              <span className={pillClass}>Notas de psicología</span>
              <span className={pillClass}>Panel interdisciplinario</span>
            </div>
            <dl>
              <dt className={noteLabelClass + ' mt-6'}>NOTA DE NUTRICIÓN</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-[#40373C]">
                Sesión de reflexión sobre señales de saciedad; se acordó un plan flexible sin conteos.
                <small className="mt-1 block font-normal text-[11px] text-[#766C72]">12 jun 2026 · Nut. Andrea Ruiz</small>
              </dd>
              <dt className={noteLabelClass + ' mt-5'}>NOTA DE PSICOLOGÍA</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-[#40373C]">
                Trabajo emocional sobre imagen corporal; buena respuesta a las prácticas de autocompasión.
                <small className="mt-1 block font-normal text-[11px] text-[#766C72]">10 jun 2026 · Psic. Valeria Ortiz</small>
              </dd>
              <dt className={noteLabelClass + ' mt-5'}>PANEL INTERDISCIPLINARIO</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-[#40373C]">
                Coordinación de seguimiento conjunto: avances estables y buena adherencia al programa.
                <small className="mt-1 block font-normal text-[11px] text-[#766C72]">14 jun 2026 · Nota compartida</small>
              </dd>
            </dl>
            <small className={demoNoteClass}>
              Las notas y el expediente son ilustrativos; la demo no gestiona registros clínicos reales.
            </small>
          </section>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            {pacientesDemo.map(({ clave, nombre, cohorte }) => (
              <article key={clave} className={cardClass}>
                <span
                  className="grid size-11 place-items-center rounded-full bg-[#ECEFDF] text-[13px] font-bold text-[#617223]"
                  aria-hidden="true"
                >
                  {nombre.split(' ').map((word) => word[0]).join('').toUpperCase()}
                </span>
                <h3 className={miniTitleClass}>{clave}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                  {nombre} · {cohorte}
                </p>
                <button className={actionClass} onClick={() => setSection('Pacientes y expedientes')}>
                  Ver expediente <IconArrowRight size={16} aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        </>
      )}
      {section === 'Cursos' && (
        <>
          <section className={cardClass + ' max-w-[650px]'}>
            <span className={pillClass}>Gestión · Ejemplo</span>
            <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">Cursos del programa</h2>
            <p className="mt-2 leading-relaxed text-[#766C72]">
              Lecciones pregrabadas para la cohorte activa.
            </p>
          </section>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconLeaf size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Alimentación consciente</h3>
              <span className={pillClass + ' mt-3'}>Publicado</span>
            </article>
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconMoon size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Higiene del sueño</h3>
              <span className="mt-3 inline-block rounded-full border border-[#D6CDD3] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]">
                Borrador
              </span>
            </article>
            <article className={cardClass}>
              <span className={miniIconClass} aria-hidden="true"><IconHeart size={18} stroke={1.5} /></span>
              <h3 className={miniTitleClass}>Autocompasión sin espejos</h3>
              <span className={pillClass + ' mt-3'}>Publicado</span>
            </article>
          </div>
          <p className={demoNoteClass}>
            La creación, edición y publicación de cursos está próximamente; los contenidos son ilustrativos.
          </p>
        </>
      )}
      {section === 'Comunidad' && (
        <>
          <section className={cardClass + ' max-w-[650px]'}>
            <span className={pillClass}>Moderación · Ejemplo</span>
            <h2 className="mt-4 font-serif text-[28px] font-semibold text-[#581E4B]">Muro de la cohorte</h2>
            <p className="mt-2 leading-relaxed text-[#766C72]">
              Publicaciones reportadas esperando tu decisión.
            </p>
          </section>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            {reportesDemo.map(({ texto, autor }, index) => (
              <article key={index} className={cardClass}>
                <span className={pillClass}>Reportada · Ejemplo</span>
                <p className="mt-4 text-[13px] leading-relaxed text-[#40373C]">{texto}</p>
                <small className="mt-2 block text-[11px] text-[#766C72]">{autor}</small>
                <div className="mt-4 flex gap-2">
                  <span className={disabledActionClass} aria-disabled="true">Mantener</span>
                  <span className={disabledActionClass} aria-disabled="true">Ocultar</span>
                </div>
              </article>
            ))}
          </div>
          <p className={demoNoteClass}>
            La moderación no ejecuta acciones en esta demo; las publicaciones son ilustrativas.
          </p>
        </>
      )}
      {section === 'Estadísticas' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            {[
              { titulo: 'Participación semanal', valor: '82 %', progreso: 82 },
              { titulo: 'Asistencia a citas', valor: '91 %', progreso: 91 },
              { titulo: 'Cursos completados', valor: '74 %', progreso: 74 },
            ].map(({ titulo, valor, progreso }) => (
              <article key={titulo} className={cardClass}>
                <h2 className={cardTitleClass}>{titulo}</h2>
                <strong className="mt-1 block text-[22px] text-[#40373C]">{valor}</strong>
                <progress
                  aria-label={`Métrica ilustrativa de ${titulo.toLowerCase()}`}
                  value={progreso}
                  max="100"
                  className="mt-3 h-2.5 w-full accent-[#581E4B]"
                />
              </article>
            ))}
          </div>
          <p className={demoNoteClass}>
            Las métricas son ilustrativas; los reportes reales quedan como siguiente integración.
          </p>
        </>
      )}
      {section === 'Perfil' && (
        <section className={cardClass + ' max-w-[650px]'}>
          <h2 className="font-serif text-[28px] font-semibold text-[#581E4B]">Datos de tu cuenta profesional</h2>
          <dl>
            <dt className={noteLabelClass + ' mt-5'}>NOMBRE</dt>
            <dd className="mt-1.5 font-semibold break-words">{profile.nombre}</dd>
            <dt className={noteLabelClass + ' mt-5'}>CORREO ELECTRÓNICO</dt>
            <dd className="mt-1.5 font-semibold break-words">{profile.correo}</dd>
            <dt className={noteLabelClass + ' mt-5'}>ROL</dt>
            <dd className="mt-1.5 font-semibold break-words">{profile.rol}</dd>
          </dl>
          <p className="mt-3 text-sm leading-relaxed text-[#766C72]">
            Estos datos provienen de tu perfil autenticado. La configuración profesional y el panel
            interdisciplinario compartido están como siguiente integración.
          </p>
        </section>
      )}
      <footer className={footerClass}>NURA · Acompañamiento nutricional y psicológico</footer>
    </DashboardLayout>
  )
}
