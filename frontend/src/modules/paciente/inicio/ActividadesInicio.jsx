import { useEffect, useMemo, useState } from 'react'
import { IconArrowRight, IconSchool } from '@tabler/icons-react'
import { actionLink, chip, muted, shortDate } from '../../../components/CalendarioSeccion.jsx'
import { fechaHoraPago, fechaPagoDia } from '../../../components/plazoPagoActividad.js'
import { ZONA_ETIQUETA } from '../../../components/zonaHoraria.js'
import { estadoPago } from '../../../services/actividades.js'
import { resumenInicioPaciente } from './inicioModel.js'

function rangoFechas(actividad) {
  const inicio = String(actividad.fecha_inicio || '').slice(0, 10)
  const fin = String(actividad.fecha_fin || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return 'Fechas por definir'
  if (!fin || fin === inicio) return `El ${shortDate(inicio)}`
  return `Del ${shortDate(inicio)} al ${shortDate(fin)}`
}

// El servidor decide cuándo se abre cada pago; aquí solo se consulta y se
// refresca mientras el Inicio está visible. Nunca se habilita por fecha local.
function useEstadosPago(token, avisos) {
  const [estados, setEstados] = useState({})
  const ids = useMemo(() => avisos.map(aviso => aviso.id).join(','), [avisos])

  useEffect(() => {
    if (!ids) { setEstados({}); return () => {} }
    let activo = true
    let solicitando = false
    async function cargar() {
      if (solicitando) return
      solicitando = true
      try {
        const pares = await Promise.all(ids.split(',').map(async id => {
          try { return [id, await estadoPago(token, Number(id))] }
          catch (failure) { return [id, { error: failure.message }] }
        }))
        if (activo) setEstados(Object.fromEntries(pares))
      } finally { solicitando = false }
    }
    void cargar()
    function alVolver() { if (document.visibilityState === 'visible') void cargar() }
    const interval = window.setInterval(alVolver, 30_000)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      activo = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [token, ids])

  return estados
}

function AvisoPago({ aviso, pago, onPagar }) {
  const inicio = fechaPagoDia(aviso.fecha_pago_inicio)
  const fin = fechaPagoDia(aviso.fecha_pago_fin, { hora: '23:59' })
  const desde = fechaHoraPago(pago?.pago_desde)
  const limite = fechaHoraPago(pago?.reserva_pago_hasta)
  const consultando = !pago
  const habilitado = Boolean(pago && !pago.error && pago.pago_abierto !== false)

  return <li className="rounded-xl border border-[#EBC4CE] bg-[#FFF5F7] p-4 dark:border-[#6d3542] dark:bg-[#3a2029]">
    <p className="font-semibold text-[#8B2C41] dark:text-[#f2c9d4]">
      {aviso.solicitud === 'Requiere otro comprobante' ? 'Necesitamos otro comprobante' : 'Tu solicitud fue aprobada'}
    </p>
    <p className={muted + ' mt-1'}>Tienes un lugar reservado en {aviso.nombre}.</p>
    {inicio && fin && (
      <p className={muted + ' mt-1'}>Puedes pagar del {inicio} al {fin} ({ZONA_ETIQUETA}).</p>
    )}
    {limite && (
      <p className={muted + ' mt-1'}>Sube tu comprobante antes del {limite} ({ZONA_ETIQUETA}).</p>
    )}
    {!habilitado && desde && (
      <p className={muted + ' mt-1'}>La subida se habilita el {desde} ({ZONA_ETIQUETA}).</p>
    )}
    {pago?.error && <p role="alert" className={muted + ' mt-1'}>No pudimos consultar el plazo actual. Vuelve a intentarlo más tarde.</p>}
    <button type="button" className={actionLink} disabled={!habilitado} onClick={() => onPagar(aviso.id)}>
      {consultando ? 'Consultando plazo…' : 'Anexar pago'} <IconArrowRight size={15} aria-hidden="true" />
    </button>
  </li>
}

export default function ActividadesInicio({ token, actividades, loading, error, onVer, onPagar }) {
  const { avisos, inscritas } = resumenInicioPaciente(actividades)
  const estadosPago = useEstadosPago(token, avisos)

  return <section aria-label="Tus actividades" className="nura-card p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink dark:text-[#f1e6ee]">Tus actividades</h2>
        <p className={muted + ' mt-1'}>Un resumen de tus pagos e inscripciones vigentes.</p>
      </div>
      <button type="button" className={actionLink} onClick={onVer}>
        Ver mis actividades <IconArrowRight size={15} aria-hidden="true" />
      </button>
    </div>

    {loading && <p role="status" className={muted + ' mt-4'}>Consultando tus actividades…</p>}
    {error && <p role="alert" className={muted + ' mt-4'}>{error}</p>}
    {!loading && !error && inscritas.length === 0 && avisos.length === 0 && (
      <p className={muted + ' mt-4'}>Aún no tienes actividades inscritas. Explora las disponibles cuando quieras.</p>
    )}

    {avisos.length > 0 && <ul aria-label="Avisos de pago de actividades" className="mt-4 grid gap-3">
      {avisos.map(aviso => <AvisoPago key={aviso.id} aviso={aviso}
        pago={estadosPago[aviso.id]} onPagar={onPagar} />)}
    </ul>}

    {inscritas.length > 0 && <ul aria-label="Resumen de inscripciones" className="mt-4 grid gap-3 sm:grid-cols-2">
      {inscritas.map(actividad => <li key={actividad.id}
        className="rounded-xl border border-line bg-white/70 p-4 dark:border-white/10 dark:bg-[#2a2330]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={chip + ' gap-2 bg-lila-100 text-lila-700 dark:bg-[#3a2f4d] dark:text-[#e6d9f7]'}>
            <IconSchool size={14} aria-hidden="true" /> {actividad.tipo_programa}
          </span>
        </div>
        <h3 className="mt-3 break-words font-semibold leading-snug text-ink dark:text-[#f1e6ee]">{actividad.nombre}</h3>
        <p className={muted + ' mt-2'}>{rangoFechas(actividad)}</p>
        {actividad.numero_sesiones > 0 && (
          <p className="mt-1 text-xs text-muted">
            {actividad.numero_sesiones} {actividad.numero_sesiones === 1 ? 'sesión' : 'sesiones'}
          </p>
        )}
      </li>)}
    </ul>}
  </section>
}
