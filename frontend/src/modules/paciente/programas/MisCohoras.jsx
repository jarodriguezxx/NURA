import { useState } from 'react'
import {
  IconArrowLeft,
  IconArrowRight,
  IconBrain,
  IconCalendarEvent,
  IconCheck,
  IconLeaf,
  IconLock,
  IconMapPin,
  IconClock,
  IconPlayerPlay,
  IconUsersGroup,
  IconVideo,
} from '@tabler/icons-react'
import { ACTIVIDADES_SEMANA, CURSOS, ESPECIALISTAS_PROGRAMA, MIS_COHORTES } from './programasModel.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const diaTabla = 'rounded-full bg-[#F7F4F9] px-3 py-1.5 text-[11px] font-semibold text-[#581E4B]'

const ICONOS_TIPO = { 'Taller en vivo': IconLeaf, Plática: IconBrain, 'Cierre de cohorte': IconCalendarEvent }
const TOTAL_SEMANAS_MAX = 4

function FechaLarga(key) {
  const [year, month, day] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(year, month - 1, day))
}

function CursoBarras({ cursoId, cohorte }) {
  const curso = CURSOS[cursoId]
  const completadas = cohorte.leccionesCompletadas[cursoId] || 0
  const total = curso.lecciones.length
  return (
    <div className="rounded-[16px] bg-[#FCFAF2] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#40373C]">{curso.titulo}</p>
        <span className="text-[11px] font-semibold text-[#617223]">{completadas}/{total} lecciones</span>
      </div>
      <progress aria-label={`Progreso del curso ${curso.titulo}`} value={completadas} max={total}
        className="mt-2 h-2 w-full accent-[#581E4B]" />
    </div>
  )
}

function ProximoEncuentro({ cohorte, events }) {
  const proximo = events
    .filter(evento => evento.cohorte === cohorte.nombre && !evento.inscritos.some(inscrito => inscrito.nombre === 'Tú (cohorte)'))
    .sort((a, b) => a.cuando.localeCompare(b.cuando))[0]
  if (!proximo) return <p className="text-[13px] text-[#766C72]">Sin próximos encuentros de esta cohorte.</p>
  return (
    <p className="text-[13px] text-[#766C72]">
      Próximo encuentro: <strong className="text-[#40373C]">{proximo.titulo}</strong> · {FechaLarga(proximo.cuando.split(' · ')[0])}
    </p>
  )
}

export default function MisCohoras({ events, onChangeEvents, onAgendar }) {
  const [cohorteId, setCohorteId] = useState(null)
  const [cursoId, setCursoId] = useState(null)
  const [selectedEventoId, setSelectedEventoId] = useState(null)

  const cohorte = MIS_COHORTES.find(item => item.id === cohorteId)
  const curso = cohorte && CURSOS[cursoId]
  const eventoSeleccionado = events.find(evento => evento.id === selectedEventoId)
  const cupoLibre = evento => evento.cupo - evento.inscritos.length

  function inscribir(id, nombreCohorte) {
    onChangeEvents(events.map(item => item.id === id
      ? { ...item, inscritos: [...item.inscritos, { nombre: `Tú (${nombreCohorte})`, initials: ['Y', 'T'] }] }
      : item))
  }

  function declinar(id, nombreCohorte) {
    onChangeEvents(events.map(item => item.id === id
      ? { ...item, inscritos: item.inscritos.filter(inscrito => inscrito.nombre !== `Tú (${nombreCohorte})`) }
      : item))
  }

  // Detalle de una lección (curso dentro de la cohorte).
  if (cohorte && curso) {
    const completadas = cohorte.leccionesCompletadas[cursoId] || 0
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setCursoId(null)} className={actionLink}>
          <IconArrowLeft size={18} aria-hidden /> Volver a {cohorte.nombre}
        </button>
        <section className={card + ' max-w-3xl'}>
          <span className={pill}><IconLock size={14} aria-hidden /> {cohorte.nombre} · curso de la cohorte</span>
          <h2 className="mt-4 font-serif text-3xl font-semibold text-[#581E4B]">{curso.titulo}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#766C72]">{curso.descripcion}</p>

          <div className="mt-6 aspect-video w-full overflow-hidden rounded-[20px] bg-[#40373C]" aria-label="Reproductor de video de ejemplo">
            <div className="flex h-full flex-col items-center justify-center gap-3 text-white/90">
              <IconPlayerPlay size={46} stroke={1.3} aria-hidden />
              <p className="text-sm font-semibold">Video de ejemplo · se reproduce con el backend (RF-10)</p>
              <small className="text-xs text-white/60">Arranque en menos de 3 segundos cuando se conecte la biblioteca real.</small>
            </div>
          </div>

          <progress aria-label="Progreso del curso" value={completadas} max={curso.lecciones.length}
            className="mt-6 h-2 w-full accent-[#581E4B]" />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#766C72]">
            <span>{completadas} de {curso.lecciones.length} lecciones · a tu ritmo, sin exigencias</span>
            <span>{curso.duracion}</span>
          </div>

          <ol className="mt-6 divide-y divide-[#ECE4E7]">
            {curso.lecciones.map((leccion, index) => {
              const estado = index < completadas ? 'Completada' : index === completadas ? 'Siguiente' : 'Por venir'
              return (
                <li key={leccion} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={'grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-bold ' +
                      (estado === 'Completada' ? 'bg-[#EEF3E9] text-[#3E623A]' : 'bg-[#F7F4F9] text-[#7A426E]')}>
                      {estado === 'Completada' ? <IconCheck size={16} aria-hidden /> : index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#40373C]">{leccion}</p>
                      <p className="text-[11px] text-[#766C72]">{estado === 'Siguiente' ? 'Disponible para empezar cuando quieras' : 'Se libera al avanzar el curso'}</p>
                    </div>
                  </div>
                  <span className={estado === 'Siguiente' ? 'rounded-full border border-[#7A426E] px-3 py-1 text-[11px] font-semibold text-[#581E4B]' : pill}>
                    {estado}
                  </span>
                </li>
              )
            })}
          </ol>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-5">
            <button type="button" disabled title="Solo diseño: la reproducción de video llega con el backend"
              className={primary + ' cursor-not-allowed opacity-60'}>
              <IconPlayerPlay size={18} aria-hidden /> Reproducir siguiente lección · Próximamente
            </button>
            <small className="inline-flex items-center gap-1.5 text-[11px] text-[#766C72]"><IconLock size={14} aria-hidden /> Sin temporizadores ni medallas: avanzas a tu ritmo.</small>
          </div>
        </section>
      </div>
    )
  }

  // Detalle de una cohorte: sus cursos integrados, actividades y eventos propios.
  if (cohorte) {
    const eventosCohorte = events
      .filter(evento => evento.cohorte === cohorte.nombre)
      .sort((a, b) => a.cuando.localeCompare(b.cuando))
    const activa = cohorte.estado === 'Activa'
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => { setCohorteId(null); setSelectedEventoId(null) }} className={actionLink}>
          <IconArrowLeft size={18} aria-hidden /> Todas mis cohoras
        </button>
        <section className={banner}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className={eyebrow}>{cohorte.estado === 'Completada' ? 'Programa terminado' : 'Mi cohorte'}</p>
            <span className={activa ? pill : pillLavanda}>
              <IconUsersGroup size={14} aria-hidden /> {cohorte.integrantes} de {cohorte.cupoTotal} integrantes
            </span>
          </div>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">{cohorte.nombre} · Semana {cohorte.semana} de {cohorte.totalSemanas}</h2>
          <progress aria-label={`Semana ${cohorte.semana} de ${cohorte.totalSemanas}`} value={cohorte.semana}
            max={cohorte.totalSemanas} className="mt-4 h-2 w-full max-w-md accent-[#581E4B]" />
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
            {activa
              ? 'Cohortes reducidas de 8 a 10 personas durante 4 semanas (RF-09). Lo que pasa aquí, aquí se queda: espacio seguro y libre de juicios.'
              : 'Programa terminado: tus lecciones siguen disponibles y puedes volver a la comunidad cuando quieras.'}
          </p>
        </section>

        {activa && (
          <section aria-labelledby="this-week-title" className={card + ' max-w-xl'}>
            <h3 id="this-week-title" className="font-serif text-xl font-semibold text-[#581E4B]">Actividades de esta semana</h3>
            <ul className="mt-4 divide-y divide-[#ECE4E7]">
              {ACTIVIDADES_SEMANA.map(actividad => (
                <li key={actividad.titulo} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span className="rounded-full bg-[#EAF0D8] px-3 py-1 text-[11px] font-semibold text-[#617223]">{actividad.dia}</span>
                  <div className="min-w-0 flex-1 px-3">
                    <p className="truncate text-[13px] font-semibold text-[#40373C]">{actividad.titulo}</p>
                    <p className="truncate text-[11px] text-[#766C72]">{actividad.detalle}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="courses-cohort-title">
          <p className={eyebrow}>CURSOS DE ESTA COHORTE</p>
          <h3 id="courses-cohort-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">Tu material, dentro del programa</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {cohorte.cursos.map(idCurso => (
              <div key={idCurso}>
                <CursoBarras cursoId={idCurso} cohorte={cohorte} />
                <button type="button" className={actionLink + ' mt-2'} onClick={() => setCursoId(idCurso)}>
                  Ver lecciones <IconArrowRight size={16} aria-hidden />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="events-cohort-title">
          <p className={eyebrow}>EVENTOS Y TALLERES DE ESTA COHORTE</p>
          <h3 id="events-cohort-title" className="mt-2 font-serif text-2xl font-semibold text-[#581E4B]">Próximos encuentros</h3>
          <div className="mt-4 grid gap-5 lg:grid-cols-3">
            {eventosCohorte.map(evento => {
              const Icon = ICONOS_TIPO[evento.tipo] || IconCalendarEvent
              const inscrita = evento.inscritos.some(inscrito => inscrito.nombre === `Tú (${cohorte.nombre})`)
              return (
                <article key={evento.id} className={card}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={pill}><Icon size={14} aria-hidden /> {evento.tipo}</span>
                    <span className={inscrita ? pill : pillLavanda}>{cupoLibre(evento)} cupos</span>
                  </div>
                  <h4 className="mt-4 font-serif text-lg font-semibold leading-snug text-[#40373C]">{evento.titulo}</h4>
                  <p className="mt-2 flex flex-col gap-1 text-[12px] text-[#766C72]">
                    <span className="inline-flex items-center gap-1.5"><IconCalendarEvent size={15} aria-hidden /> {FechaLarga(evento.cuando.split(' · ')[0])}</span>
                    <span className="inline-flex items-center gap-1.5"><IconClock size={15} aria-hidden /> {evento.cuando.split(' · ')[1]} · {evento.duracion}</span>
                    <span className="inline-flex items-center gap-1.5">{evento.modalidad.includes('En línea') ? <IconVideo size={15} aria-hidden /> : <IconMapPin size={15} aria-hidden />} {evento.modalidad}</span>
                  </p>
                  <button type="button" onClick={() => setSelectedEventoId(evento.id)} className={actionLink + ' mt-4'}>
                    Ver detalle y participantes <IconArrowRight size={16} aria-hidden />
                  </button>
                </article>
              )
            })}
            {!eventosCohorte.length && <p className="text-sm text-[#766C72]">Sin encuentros programados para esta cohorte.</p>}
          </div>
        </section>

        {eventoSeleccionado && eventoSeleccionado.cohorte === cohorte.nombre && (() => {
          const evento = eventoSeleccionado
          const inscrita = evento.inscritos.some(inscrito => inscrito.nombre === `Tú (${cohorte.nombre})`)
          return (
            <section className={card + ' max-w-3xl'} aria-label={evento.titulo}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className={pill}><IconCheck size={14} aria-hidden /> {evento.tipo}</span>
                  <h3 className="mt-3 font-serif text-2xl font-semibold text-[#581E4B]">{evento.titulo}</h3>
                </div>
                <span className={pillLavanda}>{cupoLibre(evento)} {cupoLibre(evento) === 1 ? 'cupo' : 'cupos'} de {evento.cupo}</span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-[#40373C]">{evento.descripcion}</p>
              <p className="mt-3 text-sm text-[#766C72]">
                {FechaLarga(evento.cuando.split(' · ')[0])} · {evento.cuando.split(' · ')[1]} · {evento.duracion} · {evento.modalidad}
              </p>
              <p className={eyebrow + ' mt-6'}>PARTICIPANTES INSCRITAS</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {evento.inscritos.length ? evento.inscritos.map((inscrito, index) => (
                  <li key={index} className="flex items-center gap-3 rounded-[14px] bg-[#FCFAF2] px-4 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#ECEFDF] text-[11px] font-bold text-[#617223]" aria-hidden="true">
                      {inscrito.initials.join('')}
                    </span>
                    <span className="truncate text-[13px] font-medium text-[#40373C]">{inscrito.nombre}</span>
                  </li>
                )) : <li className="rounded-[14px] bg-[#FCFAF2] px-4 py-3 text-[13px] text-[#766C72]">Aún no hay inscripciones; tu presencia encendería la lista.</li>}
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {inscrita ? (
                  <>
                    <span className={pill}><IconCheck size={14} aria-hidden /> Tu lugar está reservado (ejemplo)</span>
                    <button type="button" className={ghost} onClick={() => declinar(evento.id, cohorte.nombre)}>Liberar mi lugar</button>
                  </>
                ) : (
                  <button type="button" className={primary} disabled={cupoLibre(evento) === 0} onClick={() => inscribir(evento.id, cohorte.nombre)}>
                    {cupoLibre(evento) === 0 ? 'Cupo lleno' : 'Inscribirme'}
                  </button>
                )}
                <small className="text-[11px] leading-relaxed text-[#766C72]">Inscripción de ejemplo: el control real de cupos (RF-11) llega con el backend.</small>
              </div>
            </section>
          )
        })()}
      </div>
    )
  }

  // Resumen: mis cohoras (puede estar en varias) + mi equipo acompañante.
  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Mi programa</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Mis cohoras y su material</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Puede que estés en más de una cohorte: cada una trae sus propios cursos, talleres y ritmo. Avanza en la que sientas, sin prisa.
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {MIS_COHORTES.map(item => (
          <article key={item.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-xl font-semibold text-[#40373C]">{item.nombre}</h3>
              <span className={item.estado === 'Activa' ? pill : pillLavanda}>{item.estado}</span>
            </div>
            <p className="mt-2 text-[13px] text-[#766C72]">Semana {item.semana} de {Math.min(item.totalSemanas, TOTAL_SEMANAS_MAX)} · {item.integrantes} de {item.cupoTotal} integrantes</p>
            <progress aria-label={`Avance de ${item.nombre}`} value={item.semana} max={item.totalSemanas}
              className="mt-3 h-2 w-full accent-[#581E4B]" />
            <div className="mt-4 space-y-3">
              {item.cursos.map(idCurso => <CursoBarras key={idCurso} cursoId={idCurso} cohorte={item} />)}
            </div>
            <ProximoEncuentro cohorte={item} events={events} />
            <button type="button" className={actionLink + ' mt-4'} onClick={() => setCohorteId(item.id)}>
              Abrir cohorte completa <IconArrowRight size={16} aria-hidden />
            </button>
          </article>
        ))}
      </div>

      <section aria-labelledby="equipo-title" className={card + ' max-w-3xl'}>
        <h3 id="equipo-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Mi equipo acompañante</h3>
        <p className="mt-2 text-sm text-[#766C72]">Las dos especialistas coordinan todas tus cohoras, con notas resguardadas y consentimiento explícito.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {ESPECIALISTAS_PROGRAMA.map(especialista => (
            <div key={especialista.id} className="rounded-[16px] bg-[#FCFAF2] p-4">
              <p className="flex items-center gap-2 font-serif text-lg font-semibold text-[#40373C]">
                {especialista.id === 'nutricion' ? <IconLeaf size={18} aria-hidden /> : <IconBrain size={18} aria-hidden />} {especialista.nombre}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#766C72]">{especialista.funcion} · {especialista.modalidad}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {especialista.dias.map(dia => <li key={dia} className={diaTabla}>{dia}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <button type="button" className={primary + ' mt-5'} onClick={onAgendar}>Agendar con ella <IconArrowRight size={18} aria-hidden /></button>
        <p className="mt-4 rounded-[12px] bg-[#EEF3E9] px-4 py-3 text-[11px] leading-relaxed text-[#3E623A]">
          Horarios de ejemplo: la validación real de traslapes (RF-08) y la sincronización llegan con el backend.
        </p>
      </section>
    </div>
  )
}
