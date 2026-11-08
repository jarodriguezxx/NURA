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
import { banner, card, eyebrow, pill, pillLavanda, primary, ghost, actionLink, diaTabla } from '../../../components/ui.js'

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
    <div className="rounded-[16px] bg-soft p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">{curso.titulo}</p>
        <span className="text-[11px] font-medium text-accent">{completadas}/{total} lecciones</span>
      </div>
      <div className="nura-progress mt-2" role="progressbar" aria-label={`Progreso del curso ${curso.titulo}`}
        aria-valuenow={completadas} aria-valuemin={0} aria-valuemax={total}>
        <span style={{ width: `${(completadas / total) * 100}%` }} />
      </div>
    </div>
  )
}

function ProximoEncuentro({ cohorte, events }) {
  const proximo = events
    .filter(evento => evento.cohorte === cohorte.nombre && !evento.inscritos.some(inscrito => inscrito.nombre === 'Tú (cohorte)'))
    .sort((a, b) => a.cuando.localeCompare(b.cuando))[0]
  if (!proximo) return <p className="mt-4 text-[13px] text-muted">Sin próximos encuentros de esta cohorte.</p>
  return (
    <p className="mt-4 text-[13px] text-muted">
      Próximo encuentro: <strong className="text-ink">{proximo.titulo}</strong> · {FechaLarga(proximo.cuando.split(' · ')[0])}
    </p>
  )
}

export default function MisCohoras({ events, onChangeEvents, onAgendar }) {
  const [cohorteId, setCohorteId] = useState(null)
  const [cursoId, setCursoId] = useState(null)
  const [selectedEventoId, setSelectedEventoId] = useState(null)
  const [vista, setVista] = useState('recientes')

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
          <h2 className="mt-4 text-3xl font-medium text-heading">{curso.titulo}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{curso.descripcion}</p>

          <div className="mt-6 aspect-video w-full overflow-hidden rounded-[20px] bg-[#2b2631]" aria-label="Reproductor de video">
            <div className="flex h-full flex-col items-center justify-center gap-3 text-white/90">
              <IconPlayerPlay size={46} stroke={1.3} aria-hidden />
              <small className="text-xs text-white/60">Arranque en menos de 3 segundos cuando se conecte la biblioteca real.</small>
            </div>
          </div>

          <div className="nura-progress mt-6" role="progressbar" aria-label="Progreso del curso"
            aria-valuenow={completadas} aria-valuemin={0} aria-valuemax={curso.lecciones.length}>
            <span style={{ width: `${(completadas / curso.lecciones.length) * 100}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>{completadas} de {curso.lecciones.length} lecciones · a tu ritmo, sin exigencias</span>
            <span>{curso.duracion}</span>
          </div>

          <ol className="mt-6 divide-y divide-line">
            {curso.lecciones.map((leccion, index) => {
              const estado = index < completadas ? 'Completada' : index === completadas ? 'Siguiente' : 'Por venir'
              return (
                <li key={leccion} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={'grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-bold ' +
                      (estado === 'Completada' ? 'bg-salvia-100 text-salvia-600' : 'bg-lila-100 text-lila-700')}>
                      {estado === 'Completada' ? <IconCheck size={16} aria-hidden /> : index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{leccion}</p>
                      <p className="text-[11px] text-muted">{estado === 'Siguiente' ? 'Disponible para empezar cuando quieras' : 'Se libera al avanzar el curso'}</p>
                    </div>
                  </div>
                  <span className={estado === 'Siguiente' ? 'rounded-full border border-lila-500 px-3 py-1 text-[11px] font-medium text-lila-500' : pill}>
                    {estado}
                  </span>
                </li>
              )
            })}
          </ol>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <button type="button" disabled title="Video no disponible todavía"
              className={primary + ' cursor-not-allowed'}>
              <IconPlayerPlay size={18} aria-hidden /> Reproducir siguiente lección · Próximamente
            </button>
            <small className="inline-flex items-center gap-1.5 text-[11px] text-muted"><IconLock size={14} aria-hidden /> Sin temporizadores ni medallas: avanzas a tu ritmo.</small>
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
          <IconArrowLeft size={18} aria-hidden /> Todas mis actividades
        </button>
        <section className={banner}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className={eyebrow}>{cohorte.estado === 'Completada' ? 'Programa terminado' : 'Mi cohorte'}</p>
            <span className={activa ? pill : pillLavanda}>
              <IconUsersGroup size={14} aria-hidden /> {cohorte.integrantes} de {cohorte.cupoTotal} integrantes
            </span>
          </div>
          <h2 className="mt-3 text-3xl font-medium text-heading">{cohorte.nombre} · Semana {cohorte.semana} de {cohorte.totalSemanas}</h2>
          <div className="nura-progress mt-4 max-w-md" role="progressbar" aria-label={`Semana ${cohorte.semana} de ${cohorte.totalSemanas}`}
            aria-valuenow={cohorte.semana} aria-valuemin={0} aria-valuemax={cohorte.totalSemanas}>
            <span style={{ width: `${(cohorte.semana / cohorte.totalSemanas) * 100}%` }} />
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            {activa
              ? 'Cohortes reducidas de 8 a 10 personas durante 4 semanas (RF-09). Lo que pasa aquí, aquí se queda: espacio seguro y libre de juicios.'
              : 'Programa terminado: tus lecciones siguen disponibles y puedes volver a la comunidad cuando quieras.'}
          </p>
        </section>

        {activa && (
          <section aria-labelledby="this-week-title" className={card + ' max-w-xl'}>
            <h3 id="this-week-title" className="text-xl font-medium text-heading">Actividades de esta semana</h3>
            <ul className="mt-4 divide-y divide-line">
              {ACTIVIDADES_SEMANA.map(actividad => (
                <li key={actividad.titulo} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span className="rounded-full bg-salvia-100 px-3 py-1 text-[11px] font-medium text-salvia-600 dark:bg-[#2f3a28] dark:text-[#c5d883]">{actividad.dia}</span>
                  <div className="min-w-0 flex-1 px-3">
                    <p className="truncate text-[13px] font-medium text-ink">{actividad.titulo}</p>
                    <p className="truncate text-[11px] text-muted">{actividad.detalle}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="courses-cohort-title">
          <p className={eyebrow}>CURSOS DE ESTA COHORTE</p>
          <h3 id="courses-cohort-title" className="mt-2 text-2xl font-medium text-heading">Tu material, dentro del programa</h3>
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
          <h3 id="events-cohort-title" className="mt-2 text-2xl font-medium text-heading">Próximos encuentros</h3>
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
                  <h4 className="mt-4 text-lg font-medium leading-snug text-ink">{evento.titulo}</h4>
                  <p className="mt-2 flex flex-col gap-1 text-[12px] text-muted">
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
            {!eventosCohorte.length && <p className="text-sm text-muted">Sin encuentros programados para esta cohorte.</p>}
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
                  <h3 className="mt-3 text-2xl font-medium text-heading">{evento.titulo}</h3>
                </div>
                <span className={pillLavanda}>{cupoLibre(evento)} {cupoLibre(evento) === 1 ? 'cupo' : 'cupos'} de {evento.cupo}</span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink">{evento.descripcion}</p>
              <p className="mt-3 text-sm text-muted">
                {FechaLarga(evento.cuando.split(' · ')[0])} · {evento.cuando.split(' · ')[1]} · {evento.duracion} · {evento.modalidad}
              </p>
              <p className={eyebrow + ' mt-6'}>PARTICIPANTES INSCRITAS</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {evento.inscritos.length ? evento.inscritos.map((inscrito, index) => (
                  <li key={index} className="flex items-center gap-3 rounded-[14px] bg-soft px-4 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lila-100 text-[11px] font-bold text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]" aria-hidden="true">
                      {inscrito.initials.join('')}
                    </span>
                    <span className="truncate text-[13px] font-medium text-ink">{inscrito.nombre}</span>
                  </li>
                )) : <li className="rounded-[14px] bg-soft px-4 py-3 text-[13px] text-muted">Aún no hay inscripciones; tu presencia encendería la lista.</li>}
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {inscrita ? (
                  <>
                    <span className={pill}><IconCheck size={14} aria-hidden /> Tu lugar está reservado</span>
                    <button type="button" className={ghost} onClick={() => declinar(evento.id, cohorte.nombre)}>Liberar mi lugar</button>
                  </>
                ) : (
                  <button type="button" className={primary} disabled={cupoLibre(evento) === 0} onClick={() => inscribir(evento.id, cohorte.nombre)}>
                    {cupoLibre(evento) === 0 ? 'Cupo lleno' : 'Inscribirme'}
                  </button>
                )}
              </div>
            </section>
          )
        })()}
      </div>
    )
  }

  // Resumen: Recientes (activas o por comenzar) / Historial (finalizadas).
  const lista = MIS_COHORTES.filter(item => (vista === 'historial') === (item.estado === 'Completada'))

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Mis actividades</p>
        <h2 className="mt-3 text-3xl font-medium text-heading">Cursos, talleres y eventos</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
          Aquí están las actividades en las que te inscribiste. Avanza en la que sientas, sin prisa.
        </p>
      </section>

      <div role="tablist" aria-label="Filtrar actividades" className="flex gap-2">
        {[['recientes', 'Recientes'], ['historial', 'Historial']].map(([clave, nombre]) => (
          <button key={clave} type="button" role="tab" aria-selected={vista === clave} onClick={() => setVista(clave)}
            className={'nura-btn ' + (vista === clave ? 'nura-btn-dark' : 'nura-btn-ghost')}>
            {nombre}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {lista.map(item => (
          <article key={item.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xl font-medium text-ink">{item.nombre}</h3>
              <span className={item.estado === 'Activa' ? pill : pillLavanda}>{item.estado}</span>
            </div>
            <p className="mt-2 text-[13px] text-muted">Semana {item.semana} de {Math.min(item.totalSemanas, TOTAL_SEMANAS_MAX)} · {item.integrantes} de {item.cupoTotal} integrantes</p>
            <div className="nura-progress mt-3" role="progressbar" aria-label={`Avance de ${item.nombre}`}
              aria-valuenow={item.semana} aria-valuemin={0} aria-valuemax={item.totalSemanas}>
              <span style={{ width: `${(item.semana / item.totalSemanas) * 100}%` }} />
            </div>
            <div className="mt-4 space-y-3">
              {item.cursos.map(idCurso => <CursoBarras key={idCurso} cursoId={idCurso} cohorte={item} />)}
            </div>
            <ProximoEncuentro cohorte={item} events={events} />
            <button type="button" className={actionLink + ' mt-4'} onClick={() => setCohorteId(item.id)}>
              Abrir cohorte completa <IconArrowRight size={16} aria-hidden />
            </button>
          </article>
        ))}

        {!lista.length && (
          <p className="text-sm text-muted">
            {vista === 'historial' ? 'Aún no tienes actividades finalizadas.' : 'No tienes actividades por comenzar o en curso.'}
          </p>
        )}
      </div>

      <section aria-labelledby="equipo-title" className={card + ' max-w-3xl'}>
        <h3 id="equipo-title" className="text-2xl font-medium text-heading">Mi equipo acompañante</h3>
        <p className="mt-2 text-sm text-muted">Las dos especialistas coordinan todas tus cohoras, con notas resguardadas y consentimiento explícito.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {ESPECIALISTAS_PROGRAMA.map(especialista => (
            <div key={especialista.id} className="rounded-[16px] bg-soft p-4">
              <p className="flex items-center gap-2 text-lg font-medium text-ink">
                {especialista.id === 'nutricion' ? <IconLeaf size={18} aria-hidden /> : <IconBrain size={18} aria-hidden />} {especialista.nombre}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{especialista.funcion} · {especialista.modalidad}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {especialista.dias.map(dia => <li key={dia} className={diaTabla}>{dia}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <button type="button" className={primary + ' mt-5'} onClick={onAgendar}>Agendar con ella <IconArrowRight size={18} aria-hidden /></button>
      </section>
    </div>
  )
}

