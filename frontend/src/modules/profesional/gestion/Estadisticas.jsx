import { useState } from 'react'
import {
  IconCalendarEvent,
  IconChartBar,
  IconHeart,
  IconLeaf,
  IconSchool,
  IconUserCheck,
} from '@tabler/icons-react'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const buttonTab = 'inline-flex min-h-[44px] items-center rounded-[12px] px-4 text-[13px] font-semibold'

function Metrica({ titulo, valorText, valor, max, icono: Icon }) {
  return (
    <article className={card}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[#ECEFDF] text-[#617223]" aria-hidden="true"><Icon size={19} /></span>
        <div>
          <h3 className="font-serif text-lg font-semibold leading-snug text-[#40373C]">{titulo}</h3>
          <strong className="block text-[22px] text-[#40373C]">{valorText}</strong>
        </div>
      </div>
      <progress aria-label={`${titulo}: ${valorText}`} value={valor} max={max} className="mt-3 h-2 w-full accent-[#581E4B]" />
      <small className="mt-2 block text-[11px] text-[#766C72]">{valor} de {max}</small>
    </article>
  )
}

export default function Estadisticas({ cohortes, cursos, estadisticas }) {
  const [cohorteId, setCohorteId] = useState(cohortes[0]?.id || null)
  const cohorte = cohortes.find(item => item.id === cohorteId) || cohortes[0]
  const stats = estadisticas[cohorte.id]

  const registrosPercent = Math.round((stats.registrosDiario / cohorte.integrantes) * 100)

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Seguimiento por cohorte</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Estadísticas de {cohorte.nombre}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          La cohorte integra su material y sus encuentros: aquí ves el estado de tu grupo, incluyendo el avance de los cursos propios de esta cohorte.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className={pill}>Semana {cohorte.semana} de {cohorte.totalSemanas}</span>
          <span className={cohorte.estado === 'Activa' ? pill : pillLavanda}>{cohorte.estado}</span>
        </div>
      </section>

      <nav aria-label="Elegir cohorte" className={'flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5'}>
        {cohortes.map(item => (
          <button key={item.id} type="button" aria-pressed={item.id === cohorte.id}
            onClick={() => setCohorteId(item.id)}
            className={buttonTab + ' ' + (item.id === cohorte.id ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {item.nombre}
          </button>
        ))}
      </nav>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Metrica titulo="Participación semanal" valorText={`${stats.participacion} activas`} valor={stats.participacion} max={cohorte.integrantes} icono={IconUserCheck} />
        <Metrica titulo="Asistencia a citas" valorText={`${stats.citasAtendidas}/${stats.citasAgendadas}`} valor={stats.citasAtendidas} max={stats.citasAgendadas} icono={IconCalendarEvent} />
        <Metrica titulo="Asistencia a talleres" valorText={`${stats.talleresAsistidos}/${stats.talleresInscritos}`} valor={stats.talleresAsistidos} max={stats.talleresInscritos} icono={IconLeaf} />
        <Metrica titulo="Registro de diario" valorText={`${registrosPercent} %`} valor={stats.registrosDiario} max={cohorte.integrantes} icono={IconHeart} />
        <Metrica titulo="Cursos de la cohorte" valorText={`${cohorte.cursos.length} cursos integrados`} valor={cohorte.cursos.length} max={cursos.length} icono={IconSchool} />
        <Metrica titulo="Avance del programa" valorText={`Semana ${cohorte.semana}/${cohorte.totalSemanas}`} valor={cohorte.semana} max={cohorte.totalSemanas} icono={IconChartBar} />
      </div>

      <section aria-labelledby="courses-stats-title" className={card}>
        <h2 id="courses-stats-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Avance de los cursos de {cohorte.nombre}</h2>
        <p className="mt-2 text-sm text-[#766C72]">Lecciones completadas del grupo en cada curso propio de esta cohorte.</p>
        <ul className="mt-5 space-y-4">
          {stats.cursos.map(item => (
            <li key={item.curso} className="rounded-[16px] bg-[#FCFAF2] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#40373C]">{item.curso}</p>
                <span className="text-[11px] font-semibold text-[#617223]">{item.completadas}/{item.total} lecciones · {item.personasActivas} personas activas</span>
              </div>
              <progress aria-label={`Avance del curso ${item.curso}`} value={item.completadas} max={item.total}
                className="mt-2 h-2 w-full accent-[#581E4B]" />
            </li>
          ))}
          {!stats.cursos.length && <li className="text-sm text-[#766C72]">Esta cohorte todavía no tiene cursos integrados.</li>}
        </ul>
        {stats.nota && (
          <p className="mt-5 flex items-start gap-2 rounded-[14px] bg-[#EEF3E9] p-4 text-[13px] leading-relaxed text-[#3E623A]">
            <span aria-hidden="true">🌿</span>
            <span>Observación con cariño: {stats.nota}</span>
          </p>
        )}
      </section>

      <p className="text-center text-[11px] leading-relaxed text-[#766C72]">
        Métricas ilustrativas por cohorte. Los valores reales se calcularán en el backend con los datos autorizados por cada cohorte.
      </p>
    </div>
  )
}
