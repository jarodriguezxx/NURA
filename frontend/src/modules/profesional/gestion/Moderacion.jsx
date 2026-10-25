import { useState } from 'react'
import {
  IconAlertTriangle,
  IconCheck,
  IconEye,
  IconMessageOff,
  IconQuote,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { TESTIMONIOS_PUBLICADOS_ADMIN } from '../gestion/gestionModel.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillOculta = 'inline-flex items-center gap-1.5 rounded-full bg-[#EEE9E8] px-3 py-1.5 text-[11px] font-semibold text-[#766C72]'
const pillElimina = 'inline-flex items-center gap-1.5 rounded-full bg-[#F9EDF1] px-3 py-1.5 text-[11px] font-semibold text-[#A02C41]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const buttonTab = 'inline-flex min-h-[44px] items-center rounded-[12px] px-4 text-[13px] font-semibold'
const ghost = 'inline-flex min-h-[40px] items-center rounded-[14px] border border-[#D6CDD3] px-4 text-[13px] font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'

export default function Moderacion({ reportes, onReportes, testimonios, onTestimonios }) {
  const [tab, setTab] = useState('Publicaciones reportadas')

  function decidir(id, estado) {
    onReportes(reportes.map(reporte => reporte.id === id ? { ...reporte, estado } : reporte))
  }

  function aprobarTestimonio(id) {
    onTestimonios(testimonios.map(testimonio => testimonio.id === id ? { ...testimonio, estado: 'Publicado' } : testimonio))
  }

  function rechazarTestimonio(id) {
    onTestimonios(testimonios.map(testimonio => testimonio.id === id ? { ...testimonio, estado: 'Rechazado' } : testimonio))
  }

  const enEspera = testimonios.filter(testimonio => testimonio.estado === 'En revisión')
  const publicados = [...TESTIMONIOS_PUBLICADOS_ADMIN,
    ...testimonios.filter(testimonio => testimonio.estado === 'Publicado')
      .map(testimonio => ({ id: testimonio.id, autor: testimonio.autor, texto: testimonio.texto })),
  ]

  return (
    <div className="space-y-5">
      <section className={banner}>
        <p className={eyebrow}>Comunidad y revisión</p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Muro de la cohorte y testimonios</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">
          Decide con calma: mantener, ocultar o eliminar publicaciones reportadas (RF-16) y aprobar testimonios (RF-17).
        </p>
      </section>

      <nav aria-label="Revisión de comunidad" className={'flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5'}>
        {['Publicaciones reportadas', 'Testimonios'].map(nombre => (
          <button key={nombre} type="button" aria-pressed={tab === nombre}
            onClick={() => setTab(nombre)}
            className={buttonTab + ' ' + (tab === nombre ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {nombre}{nombre === 'Testimonios' && ` · ${enEspera.length}`}
          </button>
        ))}
      </nav>

      {tab === 'Publicaciones reportadas' && (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            {reportes.map(reporte => (
              <article key={reporte.id} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={reporte.estado === 'En revisión' ? pillLavanda : reporte.estado === 'Publicada' ? pill : reporte.estado === 'Ocultada' ? pillOculta : pillElimina}>
                    <IconEye size={14} aria-hidden /> {reporte.estado}
                  </span>
                  <small className="text-[11px] text-[#766C72]">{reporte.autor}</small>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[#40373C]">{reporte.texto}</p>
                <p className="mt-2 flex items-start gap-2 text-[11px] leading-relaxed text-[#766C72]">
                  <IconAlertTriangle size={14} className="mt-0.5 shrink-0 text-[#A02C41]" aria-hidden /> Motivo del reporte: {reporte.motivo}
                </p>
                {reporte.estado === 'En revisión' ? (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#ECE4E7] pt-4">
                    <button type="button" className={ghost} onClick={() => decidir(reporte.id, 'Publicada')}><IconCheck size={15} aria-hidden /> Mantener</button>
                    <button type="button" className={ghost} onClick={() => decidir(reporte.id, 'Ocultada')}><IconMessageOff size={15} aria-hidden /> Ocultar</button>
                    <button type="button" className="inline-flex min-h-[40px] items-center rounded-[14px] px-3 text-[13px] font-semibold text-[#A02C41] hover:underline"
                      onClick={() => decidir(reporte.id, 'Eliminada')}>
                      <IconTrash size={15} aria-hidden /> Eliminar
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#ECE4E7] pt-4">
                    <small className="text-[11px] text-[#766C72]">Decisión registrada en tu sesión de diseño.</small>
                    <button type="button" className="text-[12px] font-semibold text-[#581E4B] hover:underline" onClick={() => decidir(reporte.id, 'En revisión')}>Revisar de nuevo</button>
                  </div>
                )}
              </article>
            ))}
            {!reportes.length && <p className="text-sm text-[#766C72]">No hay publicaciones reportadas. El muro está tranquilo hoy.</p>}
          </div>
          <p className="text-[11px] leading-relaxed text-[#766C72]">
            Moderación de ejemplo: mantener/ocultar/eliminar solo actualiza esta sesión; la sincronización del muro real llega con el backend.
          </p>
        </>
      )}

      {tab === 'Testimonios' && (
        <>
          <section aria-labelledby="testimonies-review-title">
            <h2 id="testimonies-review-title" className="font-serif text-2xl font-semibold text-[#581E4B]">En revisión</h2>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              {enEspera.length ? enEspera.map(testimonio => (
                <article key={testimonio.id} className={card}>
                  <span className={pillLavanda}><IconQuote size={14} aria-hidden /> Enviado para revisión</span>
                  <p className="mt-4 text-sm leading-relaxed text-[#40373C]">“{testimonio.texto}”</p>
                  <small className="mt-2 block text-[11px] text-[#766C72]">{testimonio.autor}</small>
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-4">
                    <button type="button" className={primary} onClick={() => aprobarTestimonio(testimonio.id)}>
                      <IconCheck size={18} aria-hidden /> Aprobar y publicar
                    </button>
                    <button type="button" className={ghost} onClick={() => rechazarTestimonio(testimonio.id)}>
                      <IconX size={15} aria-hidden /> Rechazar
                    </button>
                  </div>
                </article>
              )) : (
                <p className="text-sm text-[#766C72]">No hay testimonios esperando. El flujo de envío de pacientes llega por ahí (RF-17).</p>
              )}
            </div>
          </section>

          <section aria-labelledby="testimonies-live-title">
            <h2 id="testimonies-live-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Publicadas en la comunidad</h2>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              {publicados.map(item => (
                <article key={item.id} className={card}>
                  <span className={pill}><IconCheck size={14} aria-hidden /> Publicada</span>
                  <p className="mt-4 text-sm leading-relaxed text-[#40373C]">“{item.texto}”</p>
                  <small className="mt-2 block text-[11px] text-[#766C72]">{item.autor}</small>
                </article>
              ))}
            </div>
          </section>
          <p className="text-[11px] leading-relaxed text-[#766C72]">
            Revisión de ejemplo: publicar/rechazar actualiza tu sesión; el retiro real de testimonios llega con el backend.
          </p>
        </>
      )}
    </div>
  )
}
