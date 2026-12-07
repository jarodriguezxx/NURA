import { uploadLimitMB } from '../../../services/uploadLimits.js'
import { useEffect, useState } from 'react'
import SelectorArchivo from '../../../components/SelectorArchivo.jsx'
import { precioActividad } from '../../../components/precioActividad.js'
import { fechaHoraPago } from '../../../components/plazoPagoActividad.js'
import { ZONA_ETIQUETA } from '../../../components/zonaHoraria.js'
import { actionLink, card, primary } from '../../../components/ui.js'
import { estadoPago, subirComprobante } from '../../../services/actividades.js'

const transferenciaDemo = import.meta.env.DEV ? {
  banco: 'Banco de prueba',
  titular: 'NURA Demostración',
  clabe: '•••• •••• •••• ••0000',
  referencia: 'NURA-DEMO',
} : null
const clabeDemoVisible = '•••• •••• •••• ••0000'

export default function PagoActividad({ token, actividad, onActualizado, onMyActivities }) {
  const [pago, setPago] = useState(actividad)
  const [archivo, setArchivo] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let vigente = true
    estadoPago(token, actividad.id)
      .then(datos => { if (vigente) setPago(datos) })
      .catch(fallo => { if (vigente) setError(fallo.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [token, actividad.id, revision])

  useEffect(() => {
    if (!['Pendiente de pago', 'Requiere otro comprobante'].includes(pago.solicitud)) return
    const cierre = Date.parse(pago.reserva_pago_hasta)
    const refrescar = () => setRevision(valor => valor + 1)
    const intervalo = window.setInterval(refrescar, 30000)
    const limite = Number.isFinite(cierre) ? window.setTimeout(refrescar,
      Math.min(Math.max(cierre - Date.now() + 50, 0), 2147483647)) : null
    window.addEventListener('focus', refrescar)
    return () => {
      window.clearInterval(intervalo)
      if (limite !== null) window.clearTimeout(limite)
      window.removeEventListener('focus', refrescar)
    }
  }, [pago.solicitud, pago.reserva_pago_hasta])

  async function enviar(evento) {
    evento.preventDefault()
    if (!archivo || enviando) return
    setError('')
    setEnviando(true)
    try {
      const datos = await subirComprobante(token, actividad.id, archivo)
      setPago(anterior => ({ ...anterior, ...datos, transferencia: null, motivo: null }))
      onActualizado(datos)
      setArchivo(null)
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setEnviando(false)
    }
  }

  const { solicitud } = pago
  const transferencia = pago.transferencia ?? transferenciaDemo
  const esDemo = Boolean(transferencia && import.meta.env.DEV
    && transferencia.banco === 'Banco de prueba' && transferencia.titular === 'NURA Demostración')
  const puedeSubir = ['Pendiente de pago', 'Requiere otro comprobante'].includes(solicitud)
  const pagoAbierto = pago.pago_abierto !== false
  return (
    <section className="grid items-start gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" aria-label="Pago de la actividad">
      <div className={card + ' space-y-4'}>
        <h3 className="font-serif text-xl font-semibold text-ink">
          {puedeSubir ? 'Anexar pago' : solicitud === 'Aceptada' ? 'Inscripción confirmada' : solicitud}
        </h3>
        {pago.motivo && solicitud === 'Requiere otro comprobante' && (
          <p className="whitespace-pre-wrap break-words rounded-xl bg-lila-100 p-3 text-sm text-[#581E4B]">Motivo · {pago.motivo}</p>
        )}
        {puedeSubir && !pagoAbierto && <p role="status" className="text-sm text-muted">El periodo de pago comienza el {fechaHoraPago(pago.pago_desde)} ({ZONA_ETIQUETA}).</p>}
        {puedeSubir && pagoAbierto && (
          <form onSubmit={enviar} className="space-y-3">
            <SelectorArchivo id="comprobante-actividad" archivo={archivo} onCambio={setArchivo}
              etiqueta="Comprobante de transferencia" ayuda={`PDF, JPG o PNG de hasta ${uploadLimitMB()} MB.`}
              cargando={enviando} disabled={cargando} />
            <p className="text-sm text-muted">Si lo envías a tiempo, tu lugar sigue reservado mientras la nutrióloga revisa y aprueba el comprobante.</p>
            <button type="submit" className={primary} disabled={!archivo || enviando || cargando}>
              {enviando ? 'Enviando…' : 'Anexar pago'}
            </button>
          </form>
        )}
        {solicitud === 'Pago en revisión' && (
          <div role="status" className="space-y-2 text-sm">
            <p>Recibimos tu comprobante. Tu lugar sigue reservado mientras la especialista lo revisa.</p>
            {pago.comprobante_nombre && <p className="break-words text-muted">{pago.comprobante_nombre}</p>}
          </div>
        )}
        {solicitud === 'Aceptada' && <button type="button" className={primary} onClick={onMyActivities}>Ir a Mis actividades</button>}
        {solicitud === 'Reserva vencida' && <p className="text-sm text-muted">El lugar reservado se liberó al vencer el plazo.</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        {solicitud !== 'Aceptada' && (
          <button type="button" className={actionLink} disabled={cargando || enviando}
            onClick={() => { setCargando(true); setError(''); setRevision(valor => valor + 1) }}>
            {cargando ? 'Consultando estado…' : 'Actualizar estado'}
          </button>
        )}
      </div>
      <div className="space-y-4">
        <div className={card + ' space-y-2'}>
          <p className="text-sm font-semibold text-ink">{solicitud === 'Aceptada' ? 'Pago confirmado' : solicitud}</p>
          <p className="font-serif text-xl font-semibold text-ink">{precioActividad(pago.precio_reservado_centavos)}</p>
          {puedeSubir && pago.reserva_pago_hasta && (
            <p className="text-sm text-muted">Envía tu comprobante antes del{' '}
              <time dateTime={pago.reserva_pago_hasta}>
                {fechaHoraPago(pago.reserva_pago_hasta)}
              </time> ({ZONA_ETIQUETA})
            </p>
          )}
        </div>
        {puedeSubir && !cargando && !error && (
          <div className={card + ' space-y-2 text-sm'}>
            <h4 className="font-semibold text-ink">Datos para la transferencia</h4>
            {esDemo && (
              <p className="text-xs font-medium text-muted">Datos de prueba · No realices transferencias con estos datos.</p>
            )}
            {transferencia ? (
              <>
              {transferencia.datos_cambiaron && (
                <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950" role="alert">
                  La cuenta cambió después de generar esta reserva. Esta reserva conserva los datos que se emitieron para ella; usa exactamente la cuenta mostrada aquí o confirma con la nutrióloga antes de transferir.
                </p>
              )}
              {transferencia.sin_snapshot && (
                <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950" role="alert">
                  Esta reserva no conserva una copia verificable de los datos emitidos originalmente. Los datos mostrados pueden ser actuales; confirma la cuenta con la nutrióloga antes de transferir.
                </p>
              )}
              <dl className="space-y-1 break-words">
                <div><dt className="inline font-semibold">Banco</dt><dd className="inline"> · {transferencia.banco}</dd></div>
                <div><dt className="inline font-semibold">Titular</dt><dd className="inline"> · {transferencia.titular}</dd></div>
                <div><dt className="inline font-semibold">CLABE</dt><dd className="inline"> · {esDemo ? clabeDemoVisible : transferencia.clabe}</dd></div>
                <div><dt className="inline font-semibold">Referencia</dt><dd className="inline"> · {transferencia.referencia}</dd></div>
              </dl>
              </>
            ) : <p className="text-muted">La especialista aún no ha configurado los datos de transferencia.</p>}
          </div>
        )}
      </div>
    </section>
  )
}
