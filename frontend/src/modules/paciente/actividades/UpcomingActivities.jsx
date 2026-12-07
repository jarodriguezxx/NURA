import { useEffect, useState } from 'react'
import { IconArrowLeft, IconArrowRight, IconCalendarEvent, IconSchool, IconSearch, IconUsers } from '@tabler/icons-react'
import { actionLink, card, ghost, input, label, pill, primary } from '../../../components/ui.js'
import CalendarioActividad from '../../../components/CalendarioActividad.jsx'
import { precioActividad } from '../../../components/precioActividad.js'
import PagoActividad from './PagoActividad.jsx'
import VistaPreviaCurso from '../../../components/VistaPreviaCurso.jsx'
import { applyToActivity, upcomingActivities } from '../../../services/actividades.js'
import { etiquetaAbrirActividad } from './actividadesTexto.js'

const states = {
  Pendiente: 'Solicitud en revisión',
  'Pendiente de pago': 'Pendiente de pago',
  'Pago en revisión': 'Pago en revisión',
  'Requiere otro comprobante': 'Requiere otro comprobante',
  'Reserva vencida': 'Reserva vencida',
  Aceptada: 'Inscrita',
  Rechazada: 'Solicitud rechazada',
}

const estadosPago = ['Pendiente de pago', 'Pago en revisión', 'Requiere otro comprobante']

function dateLabel(value) {
  if (!value) return 'Fecha por confirmar'
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(new Date(value + 'T12:00:00'))
}

function ActivityInfo({ activity }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted">
      <div className="flex items-center gap-2"><IconCalendarEvent size={18} aria-hidden /><dt className="sr-only">Fecha</dt><dd>{dateLabel(activity.fecha_inicio)}{activity.hora_inicio && <> · {activity.hora_inicio.slice(0, 5)}</>}</dd></div>
      <div><dt className="sr-only">Modalidad</dt><dd>{activity.modalidad}</dd></div>
      <div className="flex items-center gap-2"><IconUsers size={18} aria-hidden /><dt className="sr-only">Disponibilidad</dt><dd>{activity.lugares_disponibles} lugares disponibles</dd></div>
      <div><dt className="sr-only">Inscripción</dt><dd>{precioActividad(estadosPago.includes(activity.solicitud) ? activity.precio_reservado_centavos : activity.precio_centavos)}</dd></div>
    </dl>
  )
}

export default function UpcomingActivities({ token, profile, pagoInicial = null, onMyActivities }) {
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [retry, setRetry] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(() => Number.isSafeInteger(pagoInicial) && pagoInicial > 0 ? pagoInicial : null)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const selected = items.find((item) => item.id === selectedId)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setItems([])
    setTotal(0)
    upcomingActivities(token, { q: search })
      .then((data) => { if (active) { setItems(data.actividades); setTotal(data.total) } })
      .catch((failure) => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, search, retry])

  useEffect(() => {
    if (selectedId !== null) document.getElementById('upcoming-detail-title')?.focus()
  }, [selectedId])

  // Entrada desde el aviso de pago del Inicio: abre directamente el detalle que
  // ya trae el formulario de comprobante, sin pasar por la lista.
  useEffect(() => {
    if (pagoInicial && items.some(item => item.id === pagoInicial)) setSelectedId(pagoInicial)
  }, [pagoInicial, items])

  async function more() {
    setBusy(true)
    setError('')
    try {
      const data = await upcomingActivities(token, { q: search, offset: items.length })
      setItems((previous) => [...previous, ...data.actividades])
      setTotal(data.total)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function apply(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await applyToActivity(token, selected.id)
      setItems(previous => previous.map(item => item.id === selected.id ? {
        ...item, solicitud: result.solicitud, inscrita: result.solicitud === 'Aceptada',
        reserva_pago_hasta: result.reserva_pago_hasta, precio_reservado_centavos: result.precio_reservado_centavos,
      } : item))
      if (result.solicitud === 'Pendiente') setNotice('Tu solicitud está en revisión por la especialista.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  function back() {
    setSelectedId(null)
    setError('')
    setNotice('')
    requestAnimationFrame(() => document.getElementById('upcoming-open-' + selectedId)?.focus())
  }

  if (selected) {
    if (preview) {
      return <VistaPreviaCurso token={token} tallerId={selected.id} onVolver={() => setPreview(false)} />
    }
    const status = selected.solicitud
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <button type="button" className={actionLink} disabled={busy} onClick={back}><IconArrowLeft size={18} aria-hidden /> Volver a actividades próximas</button>
        <article className={card + ' space-y-6'}>
          <span className={pill}><IconSchool size={15} aria-hidden /> {selected.tipo_programa}</span>
          <h2 id="upcoming-detail-title" tabIndex={-1} className="text-3xl font-medium text-ink">{selected.nombre}</h2>
          <ActivityInfo activity={selected} />
          {selected.palabras_clave.length > 0 && (
            <ul className="flex flex-wrap gap-2">{selected.palabras_clave.map((word) => <li key={word} className={pill}>{word}</li>)}</ul>
          )}
          <button type="button" className={actionLink} onClick={() => setPreview(true)}>Ver vista previa</button>
          <p className="whitespace-pre-wrap break-words text-muted">{selected.descripcion || 'La especialista compartirá más información sobre esta actividad.'}</p>
          {selected.ponente && <p className="text-sm text-muted">Ponente · {selected.ponente}</p>}
          <CalendarioActividad sesiones={selected.calendario} sede={selected.sede} />
          {selected.numero_sesiones && !selected.calendario?.length && <p className="text-sm text-muted">Sesiones · {selected.numero_sesiones}</p>}
          {selected.fecha_fin && !selected.calendario?.length && <p className="text-sm text-muted">Finaliza el {dateLabel(selected.fecha_fin)}</p>}
          {status === 'Rechazada' && <p className="text-sm text-muted">Tu solicitud anterior fue rechazada.</p>}
          {status === 'Reserva vencida' && <p className="text-sm text-muted">El lugar reservado se liberó al vencer el plazo.</p>}
          {estadosPago.includes(status) && (
            <PagoActividad key={selected.id} token={token} actividad={selected} onMyActivities={onMyActivities}
              onActualizado={datos => setItems(previas => previas.map(item => item.id === selected.id ? { ...item, ...datos } : item))} />
          )}
          {(status === 'Pendiente' || status === 'Aceptada') && (
            <div className="space-y-3 rounded-2xl bg-lila-100/60 p-5 dark:bg-[#3a2f4d]">
              <p className="font-medium">{states[status] || 'Solicitud registrada'}</p>
              {status === 'Aceptada' ? <button type="button" className={primary} onClick={onMyActivities}>Ir a Mis actividades</button>
                : <p className="text-sm text-muted">La especialista revisará tu solicitud. Puedes volver a esta pantalla para consultar su estado.</p>}
            </div>
          )}
          {!['Pendiente', 'Aceptada', ...estadosPago].includes(status) && (selected.lugares_disponibles > 0 ? (
            <form onSubmit={apply} className="space-y-4 border-t border-current/10 pt-5">
              <h3 className="text-lg font-medium">{['Rechazada', 'Reserva vencida'].includes(status) ? 'Volver a solicitar acceso' : 'Solicitar acceso'}</h3>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted">Nombre</dt><dd>{profile.nombre}</dd></div>
                <div><dt className="text-muted">Correo electrónico</dt><dd className="break-words">{profile.correo}</dd></div>
              </dl>
              <p className="text-sm text-muted">La especialista revisará tu solicitud. Enviarla todavía no reserva un lugar ni confirma tu inscripción.</p>
              <button type="submit" disabled={busy} className={primary}>{busy ? 'Enviando…' : 'Enviar solicitud'}<IconArrowRight size={17} aria-hidden /></button>
            </form>
          ) : <p className="text-sm text-muted">Por ahora esta actividad no tiene lugares disponibles.</p>)}
          {notice && <p role="status" className="text-sm">{notice}</p>}
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        </article>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-muted">Descubre las próximas experiencias de Flor de higo y solicita acceso a las que te interesen. Solo se muestran actividades que aún no comienzan.</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); setSearch(query.trim()); setRetry((value) => value + 1) }}>
        <div className="min-w-0 flex-1"><label className={label} htmlFor="upcoming-search">Buscar actividad</label><input id="upcoming-search" type="search" maxLength={120} className={input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre de la actividad" /></div>
        <button type="submit" className={ghost} disabled={loading}><IconSearch size={17} aria-hidden /> Buscar</button>
      </form>
      {loading && <p role="status">Cargando actividades…</p>}
      {error && <div role="alert" className="space-y-2"><p className="text-red-700 dark:text-red-300">{error}</p><button type="button" className={actionLink} onClick={() => setRetry((value) => value + 1)}>Volver a intentar</button></div>}
      {!loading && !error && items.length === 0 && <section className={card}><h2 className="text-xl font-medium">{search ? 'No encontramos actividades con ese nombre' : 'Pronto habrá nuevas actividades'}</h2><p className="mt-2 text-sm text-muted">{search ? 'Prueba con otro nombre.' : 'Aquí aparecerán las actividades cuando la especialista las publique.'}</p></section>}
      <div className="grid gap-5 lg:grid-cols-2">
        {items.map((item) => (
          <article key={item.id} className={card + ' flex flex-col gap-4'}>
            <div className="flex items-center justify-between gap-3"><span className={pill}><IconSchool size={15} aria-hidden /> {item.tipo_programa}</span>{(item.inscrita || item.solicitud) && <span className="text-xs text-muted">{item.inscrita ? 'Inscrita' : states[item.solicitud]}</span>}</div>
            <h2 className="text-xl font-medium text-ink">{item.nombre}</h2>
            <p className="line-clamp-3 break-words text-sm text-muted">{item.descripcion || 'Conoce más sobre esta experiencia de Flor de higo.'}</p>
            <ActivityInfo activity={item} />
            <button type="button" id={'upcoming-open-' + item.id} className={actionLink + ' mt-auto'} onClick={() => { setSelectedId(item.id); setError(''); setNotice('') }}>{etiquetaAbrirActividad(item.tipo_programa)}<IconArrowRight size={17} aria-hidden /></button>
          </article>
        ))}
      </div>
      {!loading && items.length < total && <button type="button" className={ghost} disabled={busy} onClick={more}>{busy ? 'Cargando…' : 'Ver más actividades'}</button>}
    </div>
  )
}
