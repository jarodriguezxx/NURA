import { useState } from 'react'
import { IconDownload, IconFileText } from '@tabler/icons-react'
import ImagenArchivo from '../../../components/ImagenArchivo.jsx'
import { precioActividad } from '../../../components/precioActividad.js'
import { card, ghost, input, label, primary } from '../../../components/ui.js'
import { requestBlob } from '../../../services/api.js'
import { revisarPago, rutaComprobante } from '../../../services/actividades.js'

export default function PagosActividad({ token, tallerId, reservas, onCambio }) {
  const [seleccion, setSeleccion] = useState(null)
  // También aparecen las inscripciones aceptadas automáticamente: su comprobante
  // sigue en revisión aunque la etiqueta de la inscripción ya diga «Aceptada».
  const comprobantes = reservas.filter(pago => pago.comprobante_pendiente && pago.puede_revisar)
  const pago = comprobantes.find(item => item.id === seleccion) || comprobantes[0]

  return (
    <section id="pagos-actividad" className={card + ' scroll-mt-24 space-y-4'} aria-labelledby="pagos-actividad-title">
      <h3 id="pagos-actividad-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Pagos</h3>
      {!pago ? <p className="text-sm text-muted">No tienes comprobantes por revisar.</p> : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div className="space-y-2">
            <h4 className="font-semibold text-ink">Comprobantes por revisar</h4>
            {comprobantes.map(item => (
              <button key={item.id} type="button" aria-pressed={item.id === pago.id}
                className={'block w-full rounded-xl border border-[#ECE4E7] p-3 text-left text-sm ' +
                  (item.id === pago.id ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-ink hover:bg-[#FCFAF2] hover:text-[#581E4B]')}
                onClick={() => setSeleccion(item.id)}>
                <span className="block break-words font-semibold">{item.nombre}</span>
                <span className="block">{precioActividad(item.precio_reservado_centavos)}</span>
              </button>
            ))}
          </div>
          <RevisionComprobante key={pago.id + ':' + pago.comprobante_version} token={token}
            tallerId={tallerId} pago={pago} onCambio={onCambio} />
        </div>
      )}
    </section>
  )
}

function RevisionComprobante({ token, tallerId, pago, onCambio }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [pidiendo, setPidiendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const ruta = rutaComprobante(tallerId, pago.id, pago.comprobante_version)

  async function descargar() {
    setError('')
    setOcupado(true)
    try {
      const archivo = await requestBlob(ruta, { token })
      const url = URL.createObjectURL(archivo)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = pago.comprobante_nombre
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setOcupado(false)
    }
  }

  async function decidir(accion) {
    setError('')
    if (accion === 'pedir_otro' && !motivo.trim()) {
      setError('Escribe el motivo para pedir otro comprobante.')
      return
    }
    setOcupado(true)
    try {
      await revisarPago(token, tallerId, pago.id, { accion, version: pago.comprobante_version, motivo: motivo.trim() || null })
      await onCambio(accion === 'confirmar'
        ? pago.nombre + ' ya está inscrita en la actividad.'
        : 'Se pidió otro comprobante a ' + pago.nombre + '.')
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="min-w-0 space-y-4 rounded-xl border border-[#ECE4E7] p-4">
      <div>
        <h4 className="font-serif text-xl font-semibold text-[#581E4B]">Revisar comprobante</h4>
        <p className="mt-2 break-words font-semibold text-ink">{pago.nombre}</p>
        <p className="text-sm text-muted">Importe esperado · {precioActividad(pago.precio_reservado_centavos)}</p>
        <p className="text-sm text-muted">Recibido · <time dateTime={pago.comprobante_en}>
          {new Date(pago.comprobante_en).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}
        </time></p>
      </div>
      <div className="space-y-3 rounded-xl border border-[#ECE4E7] p-3">
        <p className="flex items-start gap-2 break-all text-sm text-ink">
          <IconFileText size={17} className="shrink-0" aria-hidden /> {pago.comprobante_nombre}
        </p>
        {pago.comprobante_mime?.startsWith('image/') && (
          <ImagenArchivo token={token} src={ruta} alt="Vista previa del comprobante" className="max-h-80 w-full object-contain" />
        )}
        <button type="button" className={ghost} onClick={descargar} disabled={ocupado}>
          <IconDownload size={17} aria-hidden /> Descargar comprobante
        </button>
      </div>
      {pidiendo ? (
        <form className="space-y-3" onSubmit={evento => { evento.preventDefault(); decidir('pedir_otro') }}>
          <label className={label} htmlFor="pago-motivo">Motivo para pedir otro comprobante</label>
          <textarea id="pago-motivo" className={input} rows={3} maxLength={500} required
            value={motivo} onChange={evento => setMotivo(evento.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={ocupado}>Enviar solicitud</button>
            <button type="button" className={ghost} disabled={ocupado} onClick={() => { setPidiendo(false); setError('') }}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={ocupado} onClick={() => decidir('confirmar')}>Confirmar pago</button>
          <button type="button" className={ghost} disabled={ocupado} onClick={() => setPidiendo(true)}>Pedir otro comprobante</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  )
}
