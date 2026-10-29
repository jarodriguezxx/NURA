import { useState } from 'react'
import {
  IconArrowRight,
  IconCalendarEvent,
  IconChartBar,
  IconClock,
  IconFolders,
  IconHome2,
  IconPlant2,
  IconSchool,
  IconShieldCheck,
  IconUser,
} from '@tabler/icons-react'
import GoogleAccountLink from '../../autenticacion/components/GoogleAccountLink.jsx'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import ProfessionalAgenda from '../agenda/ProfessionalAgenda.jsx'
import ExpedientePaciente from '../expediente/ExpedientePaciente.jsx'
import { PACIENTES_EXPEDIENTE, crearExpedientes } from '../expediente/expedienteModel.js'
import AdminProgramas from '../gestion/AdminProgramas.jsx'
import Moderacion from '../gestion/Moderacion.jsx'
import Estadisticas from '../gestion/Estadisticas.jsx'
import {
  crearAgendaEjemplo, crearCohortesAdmin, crearCursosAdmin, crearDisponibilidadEjemplo,
  crearEventosAdmin, crearEstadisticasCohorte, REPORTES_INICIALES, TESTIMONIOS_EN_REVISION,
} from '../gestion/gestionModel.js'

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
const cardIconClass = 'flex size-11 items-center justify-center rounded-[14px] bg-[#ECEFDF] text-[#617223]'
const cardTitleClass = 'mt-5 font-serif text-[19px] font-bold leading-[1.25] text-[#40373C]'
const actionClass = 'inline-flex items-center gap-2 pt-3 text-[13px] font-semibold text-[#581E4B] hover:underline'
const demoNoteClass = 'mt-5 text-[11px] leading-relaxed text-[#766C72]'
const footerClass = 'mt-7 text-center text-xs text-[#796B77]'
const noteLabelClass = 'text-[10px] font-semibold tracking-[0.12em] text-[#617223]'

export default function ProfessionalDashboard({ profile, health, onLogout, token }) {
  const [section, setSection] = useState('Inicio')
  const [citas, setCitas] = useState(crearAgendaEjemplo)
  const [disponibilidad, setDisponibilidad] = useState(crearDisponibilidadEjemplo)
  const [expedientes, setExpedientes] = useState(crearExpedientes)
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState(null)
  const [eventos, setEventos] = useState(crearEventosAdmin)
  const [cohortes, setCohortes] = useState(crearCohortesAdmin)
  const [cursos, setCursos] = useState(crearCursosAdmin)
  const [estadisticasCohorte] = useState(crearEstadisticasCohorte)
  const [reportes, setReportes] = useState(REPORTES_INICIALES)
  const [testimonios, setTestimonios] = useState(TESTIMONIOS_EN_REVISION.map(testimonio => ({ ...testimonio, estado: 'En revisión' })))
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
      onSelect={(next) => { setPacienteSeleccionado(null); setSection(next) }}
      profile={profile}
      onLogout={onLogout}
    >
      {section === 'Inicio' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconCalendarEvent size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Citas de la semana</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">{citas.length} citas</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
                {citas.map(cita => `${cita.cuando.split(' · ')[0]} ${cita.paciente.split(' · ')[0]}`).join('; ')}.
              </p>
              <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                Ver agenda <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconClock size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Solicitudes pendientes</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">{citas.filter(cita => cita.estado === 'Pendiente').length} solicitudes</strong>
              <p className="mt-2 text-sm leading-relaxed text-[#766C72]">Citas por confirmar o reagendar.</p>
              <button className={actionClass} onClick={() => setSection('Agenda y Citas')}>
                Revisar agenda <IconArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
            <article className={cardClass}>
              <span className={cardIconClass} aria-hidden="true"><IconShieldCheck size={20} stroke={1.5} /></span>
              <h2 className={cardTitleClass}>Publicaciones reportadas</h2>
              <strong className="mt-1 block text-[22px] text-[#40373C]">{reportes.filter(reporte => reporte.estado === 'En revisión').length} publicaciones</strong>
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
              <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight text-[#581E4B]">
                {cohortes[0].nombre} · Semana {cohortes[0].semana} de {cohortes[0].totalSemanas}
              </h2>
              <p className="text-sm leading-relaxed text-[#796B77]">
                {cohortes[0].integrantes} de {cohortes[0].cupo} personas activas esta semana, con {cohortes[0].cursos.length} cursos de su programa.
              </p>
              <progress aria-label="Actividad de la cohorte" value={cohortes[0].integrantes} max={cohortes[0].cupo} className="mt-3 h-2.5 w-full accent-[#581E4B]" />
            </div>
            <IconPlant2 className="hidden h-24 w-24 shrink-0 text-[#7A426E]/50 lg:block" aria-hidden />
          </section>
          <p className={demoNoteClass}>El avance del grupo es ilustrativo; el seguimiento real del programa todavía no está conectado.</p>
        </>
      )}
      {section === 'Agenda y Citas' && (
        <ProfessionalAgenda citas={citas} onChangeCitas={setCitas} disponibilidad={disponibilidad} onChangeDisponibilidad={setDisponibilidad} />
      )}
      {section === 'Pacientes y expedientes' && (
        pacienteSeleccionado ? (
          <ExpedientePaciente
            paciente={PACIENTES_EXPEDIENTE.find(item => item.clave === pacienteSeleccionado)}
            expediente={expedientes[pacienteSeleccionado]}
            onChange={next => setExpedientes({ ...expedientes, [pacienteSeleccionado]: next })}
            onVolver={() => setPacienteSeleccionado(null)}
            profile={profile}
          />
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-3">
              {PACIENTES_EXPEDIENTE.map(paciente => {
                const expediente = expedientes[paciente.clave]
                const totalNotas = expediente.notasNutricion.length + expediente.notasPsicologia.length + expediente.notasCompartidas.length
                return (
                  <article key={paciente.clave} className={cardClass}>
                    <span
                      className="grid size-11 place-items-center rounded-full bg-[#ECEFDF] text-[13px] font-bold text-[#617223]"
                      aria-hidden="true"
                    >
                      {paciente.nombre.split(' ').map(word => word[0]).slice(0, 2).join('').toUpperCase()}
                    </span>
                    <h2 className={cardTitleClass}>{paciente.clave} · {paciente.nombre}</h2>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#766C72]">
                      {paciente.cohorte} · Desde el {paciente.inicio}<br />
                      {expediente.diario.length} entradas compartidas · {totalNotas} notas de equipo
                    </p>
                    <button className={actionClass} onClick={() => setPacienteSeleccionado(paciente.clave)}>
                      Ver expediente <IconArrowRight size={16} aria-hidden="true" />
                    </button>
                  </article>
                )
              })}
            </div>
            <p className={demoNoteClass}>
              Lista de ejemplo. Los expedientes reales se montan con la base de datos; aquí nada se guarda al cerrar sesión.
            </p>
          </>
        )
      )}
      {section === 'Cursos' && (
        <AdminProgramas
          eventos={eventos} onEventos={setEventos}
          cohortes={cohortes} onCohortes={setCohortes}
          cursos={cursos} onCursos={setCursos}
        />
      )}
      {section === 'Comunidad' && (
        <Moderacion reportes={reportes} onReportes={setReportes} testimonios={testimonios} onTestimonios={setTestimonios} />
      )}
      {section === 'Estadísticas' && (
        <Estadisticas cohortes={cohortes} cursos={cursos} estadisticas={estadisticasCohorte} />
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
          <GoogleAccountLink token={token} email={profile.correo} />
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
