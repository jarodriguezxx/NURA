import { useEffect, useState } from 'react'
import { IconArrowLeft, IconEye, IconSend, IconSchool, IconUsersGroup } from '@tabler/icons-react'
import CalendarioActividad from './CalendarioActividad.jsx'
import { precioActividad } from './precioActividad.js'
import { fetchWorkshopPreview, requestJoin } from '../services/talleres.js'
import Ficha from './Ficha.jsx'
import { chipConteo, chipDuracion, chipModalidad, chipPalabra } from './chips.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const okClass = 'rounded-[12px] border border-[#DCE7C4] bg-[#F3F7E8] px-4 py-3 text-[13px] text-[#4C5C1B]'

function Fecha(iso) {
  if (!iso) return 'Sin fecha'
  const [anio, mes, dia] = String(iso).slice(0, 10).split('-').map(Number)
  if (!anio) return 'Sin fecha'
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(anio, mes - 1, dia))
}

// The course before joining: only the Activa fichas the specialist marked as preview.
// Patients reach it from the catalog (and can request to join from here); specialists
// use the same screen to check how their course looks from the outside.
// The state "Publicado" is never rendered: being here already means it is open.
export default function VistaPreviaCurso({ token, tallerId, onVolver, solicitable = false, onSolicitud, nota }) {
  const [taller, setTaller] = useState(null)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const [solicitud, setSolicitud] = useState(null) // 'Pendiente' | 'Rechazada' | null
  const [solicitando, setSolicitando] = useState(false)

  useEffect(() => {
    let vigente = true
    setTaller(null)
    setSolicitud(null)
    setExito('')
    fetchWorkshopPreview(token, tallerId)
      .then(datos => {
        if (vigente) { setTaller(datos); setSolicitud(datos.solicitud); setError('') }
      })
      .catch(failure => { if (vigente) setError(failure.message) })
    return () => { vigente = false }
  }, [token, tallerId])

  async function solicitar() {
    setError('')
    setExito('')
    setSolicitando(true)
    try {
      await requestJoin(token, tallerId)
      setSolicitud('Pendiente')
      setExito('Solicitud enviada: tu especialista la revisará y te avisará.')
      if (onSolicitud) await onSolicitud() // the catalog behind this screen refreshes too
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSolicitando(false)
    }
  }

  if (error && !taller) return <p role="alert" className={errorClass}>{error}</p>
  if (!taller) return <p className="text-sm text-[#766C72]">Cargando la vista previa…</p>

  return (
    <div className="space-y-5">
      <button type="button" onClick={onVolver} className={actionLink}>
        <IconArrowLeft size={18} aria-hidden /> {solicitable ? 'Volver al catálogo' : 'Volver a la actividad'}
      </button>

      <section className={banner}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={eyebrow}>{nota ? 'ASÍ LO VERÁN TUS PACIENTES' : 'VISTA PREVIA DEL CURSO'}</p>
          <span className={pill}><IconEye size={13} aria-hidden /> Vista previa</span>
        </div>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">{taller.nombre}</h2>
        {taller.descripcion && <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">{taller.descripcion}</p>}
        {(taller.palabras_clave || []).length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {taller.palabras_clave.map(palabra => (
              <li key={palabra} className={chipPalabra}>{palabra}</li>
            ))}
          </ul>
        )}
        {nota && <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-[#6F636B]">{nota}</p>}
        <ul className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
          <li className={chipDuracion}>
            {Fecha(taller.fecha_inicio)}{taller.hora_inicio && ` a las ${taller.hora_inicio.slice(0, 5)} (Mazatlán)`}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
          </li>
          <li className={chipModalidad}>{taller.modalidad}</li>
          <li className={chipConteo}>{precioActividad(taller.precio_centavos)}</li>
          <li className={chipConteo}>
            <IconUsersGroup size={12} aria-hidden className="mr-1 inline" />
            hasta {taller.cupo_maximo} participantes
          </li>
        </ul>

        {solicitable && (
          <div className="mt-5 max-w-2xl rounded-[16px] bg-white p-4">
            {error && <p role="alert" className={errorClass}>{error}</p>}
            {exito && <p role="status" className={okClass}>{exito}</p>}
            {solicitud === 'Pendiente' && !exito && (
              <p className="text-sm leading-relaxed text-[#6F636B]">
                Tu solicitud está en revisión: tu especialista te avisará cuando la resuelva.
              </p>
            )}
            {(solicitud === null || solicitud === 'Rechazada') && !exito && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm leading-relaxed text-[#6F636B]">
                  {solicitud === 'Rechazada'
                    ? 'Tu solicitud anterior fue rechazada: puedes pedir ingresar de nuevo.'
                    : 'Si te interesa esta actividad, solicita ingresar y tu especialista revisará tu solicitud.'}
                </p>
                <button type="button" className={primary} disabled={solicitando} onClick={solicitar}>
                  <IconSend size={16} aria-hidden />
                  {solicitando ? 'Enviando…' : solicitud === 'Rechazada' ? 'Volver a solicitar' : 'Solicitar ingresar'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <p className="flex items-center gap-2 text-[12px] text-[#617223]">
        <IconSchool size={14} aria-hidden />
        Solo se muestran las fichas marcadas para vista previa: el resto del contenido se abre al entrar.
      </p>

      <CalendarioActividad sesiones={taller.calendario} hora={taller.hora_inicio} sede={taller.sede} />

      {taller.actividades.length > 0 ? (
        <ul className="space-y-5">
          {taller.actividades.map(ficha => (
            <li key={ficha.id_actividad}>
              <Ficha token={token} ficha={ficha} />
            </li>
          ))}
        </ul>
      ) : (
        <section className={card + ' text-center'}>
          <h3 className="font-serif text-xl font-semibold text-[#40373C]">Esta actividad aún no muestra fichas</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
            Cuando tu especialista publique las fichas de vista previa aparecerán aquí.
          </p>
        </section>
      )}
    </div>
  )
}
