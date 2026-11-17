import { IconArrowLeft, IconEyeOff, IconSchool, IconUsersGroup } from '@tabler/icons-react'
import ChatFicha from './ChatFicha.jsx'
import Ficha from './Ficha.jsx'
import { chipConteo, chipDuracion, chipModalidad, chipPalabra } from './chips.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const actionLink = 'inline-flex items-center gap-2 text-[13px] font-semibold text-[#581E4B] hover:underline'

function Fecha(iso) {
  if (!iso) return 'Sin fecha'
  const [anio, mes, dia] = String(iso).slice(0, 10).split('-').map(Number)
  if (!anio) return 'Sin fecha'
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(anio, mes - 1, dia))
}

// The whole course exactly as an accepted participant sees it: every Activa ficha
// with its recursos de apoyo and its Chat conversation. Drafts and disabled fichas
// never render, and evidences stay out (they are personal to each participant).
// The specialist reaches this screen from the admin detail, so it reuses the detail
// already loaded there; the participant count chip is the only participant signal,
// same as the real patient view.
export default function VistaParticipanteCurso({ token, taller, onVolver }) {
  const activas = (taller.actividades || []).filter(item => item.estado === 'Activa')
  const participantes = (taller.participantes || []).length

  return (
    <div className="space-y-5">
      <button type="button" onClick={onVolver} className={actionLink}>
        <IconArrowLeft size={18} aria-hidden /> Volver al curso
      </button>

      <section className={banner}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={eyebrow}>ASÍ LO VE UNA PARTICIPANTE</p>
          <span className={pill}><IconUsersGroup size={13} aria-hidden /> Vista de participante</span>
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
        <ul className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#766C72]">
          <li className={chipDuracion}>
            {Fecha(taller.fecha_inicio)}{taller.fecha_fin ? ` → ${Fecha(taller.fecha_fin)}` : ''}
          </li>
          <li className={chipModalidad}>{taller.modalidad}</li>
          <li className={chipConteo}>
            <IconUsersGroup size={12} aria-hidden className="mr-1 inline" />
            {participantes} participantes
          </li>
        </ul>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Todo lo que ves aquí es exactamente lo que muestra una participante aceptada: fichas activas, recursos
          y conversaciones, sin calificaciones ni fechas límite.
        </p>
      </section>

      <p className="flex items-center gap-2 text-[12px] text-[#617223]">
        <IconSchool size={14} aria-hidden />
        Se muestran todas las fichas activas del curso: el contenido completo que una inscrita recorre.
      </p>

      {activas.length > 0 ? (
        <ul className="space-y-5">
          {activas.map(ficha => (
            <li key={ficha.id_actividad}>
              <Ficha token={token} ficha={ficha}>
                {ficha.tipo === 'Chat' && (
                  <ChatFicha token={token} idActividad={ficha.id_actividad} moderar />
                )}
              </Ficha>
            </li>
          ))}
        </ul>
      ) : (
        <section className={card + ' text-center'}>
          <h3 className="font-serif text-xl font-semibold text-[#40373C]">Todavía no hay fichas activas</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#766C72]">
            Cuando habilites fichas del curso, una participante las recorrería aquí con sus recursos y conversaciones.
          </p>
        </section>
      )}

      <p className="flex items-center gap-2 text-[12px] text-[#766C72]">
        <IconEyeOff size={14} aria-hidden />
        Los borradores y las fichas deshabilitadas no aparecen; cada participante solo ve y envía sus propias
        evidencias desde su cuenta.
      </p>
    </div>
  )
}
