import { useState } from 'react'
import {
  IconArrowLeft,
  IconBrain,
  IconCheck,
  IconEye,
  IconLeaf,
  IconLock,
  IconPencil,
  IconShieldLock,
  IconSparkles,
} from '@tabler/icons-react'
import { RESUMEN_IA_EJEMPLO } from './expedienteModel.js'

const banner = 'rounded-[30px] bg-[#F1ECEF] p-6 sm:p-8'
const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.12em] text-[#617223]'
const pill = 'inline-flex items-center gap-1.5 rounded-full bg-[#EAF0D8] px-3 py-1.5 text-[11px] font-semibold text-[#617223]'
const pillLavanda = 'inline-flex items-center gap-1.5 rounded-full bg-[#F5EDF3] px-3 py-1.5 text-[11px] font-semibold text-[#7A426E]'
const pillExito = 'inline-flex items-center gap-1.5 rounded-full bg-[#EEF3E9] px-3 py-1.5 text-[11px] font-semibold text-[#3E623A]'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-5 text-sm font-semibold text-white transition hover:bg-[#71305F]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-4 py-3 text-sm text-[#40373C] outline-none focus:border-[#7A426E] focus:ring-4 focus:ring-[#EEE3EB]'
const buttonTab = 'inline-flex min-h-[44px] items-center rounded-[12px] px-4 text-[13px] font-semibold'
const noteLabel = 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[#617223]'

const PESTANAS = ['Resumen', 'Diario autorizado', 'Nutrición', 'Psicología', 'Interdisciplinario', 'Resumen con IA']
const pestanaId = { Resumen: 'patient-summary', 'Diario autorizado': 'patient-diary', 'Nutrición': 'patient-nutrition', 'Psicología': 'patient-psychology', 'Interdisciplinario': 'patient-shared', 'Resumen con IA': 'patient-ai' }

function NotasLista({ notas, resguardadas }) {
  if (resguardadas) {
    return (
      <div className={'mt-4 flex items-start gap-3 rounded-[14px] bg-[#FCFAF2] p-4 text-[13px] text-[#766C72]'}>
        <IconShieldLock size={19} className="shrink-0 text-[#7A426E]" aria-hidden />
        <span>
          {notas.length
            ? `${notas.length} ${notas.length === 1 ? 'nota resguardada' : 'notas resguardadas'} de la otra especialidad (RBAC, RF-03). Firman y se custodian con tu consentimiento de cohorte.`
            : 'No hay notas de esa especialidad todavía.'}
        </span>
      </div>
    )
  }
  if (!notas.length) return <p className="mt-4 text-sm text-[#766C72]">Sin notas todavía. La primera puede ser una frase suave.</p>
  return (
    <dl className="mt-4 space-y-4">
      {notas.map((nota, index) => (
        <div key={index} className="rounded-[16px] bg-[#FCFAF2] p-4">
          <p className="text-sm leading-relaxed text-[#40373C]">{nota.texto}</p>
          <small className="mt-2 block text-[11px] text-[#766C72]">{nota.fecha} · {nota.autor}</small>
        </div>
      ))}
    </dl>
  )
}

function FormNota({ onAgregar, autor }) {
  const [texto, setTexto] = useState('')
  function enviar(event) {
    event.preventDefault()
    if (texto.trim().length < 3) return
    onAgregar({ fecha: new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date()), autor, texto: texto.trim() })
    setTexto('')
  }
  return (
    <form onSubmit={enviar} className="mt-5 rounded-[17px] bg-[#FCFAF2] p-4">
      <label htmlFor="nota-nueva" className={noteLabel}>AGREGAR NOTA FECHADA Y FIRMADA (RF-12)</label>
      <textarea id="nota-nueva" rows={3} maxLength={600} value={texto} onChange={event => setTexto(event.target.value)}
        placeholder="Escribe con la calma de siempre; se firmará con tu nombre." className={input + ' mt-3'} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" className={primary + ' disabled:cursor-not-allowed disabled:opacity-60'} disabled={texto.trim().length < 3}>
          <IconPencil size={17} aria-hidden /> Agregar nota (ejemplo)
        </button>
        <small className="text-[11px] text-[#766C72]">Se agrega al expediente de ejemplo de esta sesión.</small>
      </div>
    </form>
  )
}

export default function ExpedientePaciente({ paciente, expediente, onChange, onVolver, profile }) {
  const [pestana, setPestana] = useState('Resumen')
  const [borradorIA, setBorradorIA] = useState(null)
  const nutricionDocente = profile.rol !== 'Psicóloga'
  const psicologiaDocente = profile.rol !== 'Nutrióloga'

  function actualizar(cambios) {
    onChange({ ...expediente, ...cambios })
    setBorradorIA(null)
  }

  function generarResumenIA() {
    onChange({ ...expediente, resumenIA: { texto: RESUMEN_IA_EJEMPLO.ejemplo, estado: 'espera aprobación' } })
  }

  function guardarIA() {
    onChange({ ...expediente, resumenIA: { texto: expediente.resumenIA.texto.trim() || borradorIA || RESUMEN_IA_EJEMPLO.ejemplo, estado: 'Aprobado y guardado' } })
    setBorradorIA(null)
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={onVolver} className="inline-flex items-center gap-2 text-sm font-semibold text-[#581E4B] hover:underline">
        <IconArrowLeft size={18} aria-hidden /> Volver a la lista de pacientes
      </button>

      <section className={banner}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className={eyebrow}>{paciente.clave} · {paciente.cohorte}</p>
            <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Expediente de {paciente.nombre}</h2>
            <p className="mt-2 text-sm leading-6 text-[#6F636B]">Participante desde el {paciente.inicio}. Expediente digital conforme a notas fechadas (NOM-004-SSA3-2012, en diseño).</p>
          </div>
          <span className={pill}><IconLock size={14} aria-hidden /> Notas clínicas resguardadas</span>
        </div>
      </section>

      <nav aria-label="Secciones del expediente" className={'flex flex-wrap gap-2 rounded-[16px] border border-[#ECE4E7] bg-white p-1.5'}>
        {PESTANAS.map(nombre => (
          <button key={nombre} type="button" aria-controls={pestanaId[nombre]} aria-pressed={pestana === nombre}
            onClick={() => { setPestana(nombre); setBorradorIA(null) }}
            className={buttonTab + ' ' + (pestana === nombre ? 'bg-[#F5EDF3] text-[#581E4B]' : 'text-[#617223] hover:bg-[#FCFAF2]')}>
            {nombre}
          </button>
        ))}
      </nav>

      {pestana === 'Resumen' && (
        <section id="patient-summary" className={card + ' max-w-3xl'}>
          <h3 className="font-serif text-2xl font-semibold text-[#581E4B]">Panorama de {paciente.nombre}</h3>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-[16px] bg-[#FCFAF2] p-4"><p className={noteLabel}>SEMANA DEL PROGRAMA</p><p className="mt-2 text-lg font-semibold text-[#40373C]">2 de 4</p></div>
            <div className="rounded-[16px] bg-[#FCFAF2] p-4"><p className={noteLabel}>REGISTROS COMPARTIDOS</p><p className="mt-2 text-lg font-semibold text-[#40373C]">{expediente.diario.length} de su diario</p></div>
            <div className="rounded-[16px] bg-[#FCFAF2] p-4"><p className={noteLabel}>NOTAS DEL EQUIPO</p><p className="mt-2 text-lg font-semibold text-[#40373C]">{expediente.notasNutricion.length + expediente.notasPsicologia.length + expediente.notasCompartidas.length}</p></div>
          </div>
          <p className={noteLabel + ' mt-6'}>OBJETIVO COMPARTIDO</p>
          {expediente.cerrados.map((obj, i) => <p key={i} className="mt-2 text-sm leading-relaxed text-[#40373C]">{obj.tema}</p>)}
          <div className="mt-5 flex items-start gap-3 rounded-[14px] bg-[#EEF3E9] p-4 text-[13px] leading-relaxed text-[#3E623A]">
            <IconEye size={19} className="shrink-0" aria-hidden />
            <span>El diario autorizado muestra únicamente las entradas con las que la paciente eligió compartir (RF-05). Lo privado queda cifrado y fuera de esta vista.</span>
          </div>
        </section>
      )}

      {pestana === 'Diario autorizado' && (
        <section id="patient-diary" aria-labelledby="diary-authorized" className={card + ' max-w-3xl'}>
          <h3 id="diary-authorized" className="font-serif text-2xl font-semibold text-[#581E4B]">Diario compartido por {paciente.nombre}</h3>
          <p className="mt-2 text-sm text-[#766C72]">Seguimiento autorizado (25): entradas compartidas con consentimiento, siempre sin exposición y sin juicios.</p>
          {expediente.diario.length ? (
            <ul className="mt-5 space-y-4">
              {expediente.diario.map((entrada, i) => (
                <li key={i} className="rounded-[16px] bg-[#FCFAF2] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[13px] text-[#40373C]">{entrada.momento}</strong>
                    <span className={pillLavanda}>{entrada.visibilidad}</span>
                  </div>
                  <small className="mt-1 block text-[11px] text-[#766C72]">{entrada.fecha}</small>
                  <p className="mt-2 text-sm leading-relaxed text-[#40373C]">{entrada.resumen}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {entrada.emociones.map(emocion => <span key={emocion} className="rounded-full bg-[#EEE7EC] px-3 py-1 text-[11px] font-medium text-[#766C72]">{emocion}</span>)}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-sm text-[#766C72]">Todavía no compartió entradas de su diario.</p>}
        </section>
      )}

      {pestana === 'Nutrición' && (
        <section id="patient-nutrition" className={card + ' max-w-3xl'}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[#ECEFDF] text-[#617223]" aria-hidden="true"><IconLeaf size={19} /></span>
            <h3 className="font-serif text-2xl font-semibold text-[#581E4B]">Expediente nutricional</h3>
          </div>
          <NotasLista notas={expediente.notasNutricion} resguardadas={!nutricionDocente} />
          {nutricionDocente && <FormNota autor={profile.nombre} onAgregar={nota => actualizar({ notasNutricion: [...expediente.notasNutricion, nota] })} />}
        </section>
      )}

      {pestana === 'Psicología' && (
        <section id="patient-psychology" className={card + ' max-w-3xl'}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[#ECEFDF] text-[#617223]" aria-hidden="true"><IconBrain size={19} /></span>
            <h3 className="font-serif text-2xl font-semibold text-[#581E4B]">Expediente psicológico</h3>
          </div>
          <NotasLista notas={expediente.notasPsicologia} resguardadas={!psicologiaDocente} />
          {psicologiaDocente && <FormNota autor={profile.nombre} onAgregar={nota => actualizar({ notasPsicologia: [...expediente.notasPsicologia, nota] })} />}
        </section>
      )}

      {pestana === 'Interdisciplinario' && (
        <section id="patient-shared" aria-labelledby="shared-title" className={card + ' max-w-3xl'}>
          <h3 id="shared-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Panel interdisciplinario</h3>
          <p className="mt-2 text-sm text-[#766C72]">Historial compartido entre las dos especialistas (RF-13): ambas añaden notas y coordinan el cuidado.</p>
          <NotasLista notas={expediente.notasCompartidas} resguardadas={false} />
          <FormNota autor={`${profile.nombre} · Nota compartida`} onAgregar={nota => actualizar({ notasCompartidas: [...expediente.notasCompartidas, nota] })} />
        </section>
      )}

      {pestana === 'Resumen con IA' && (
        <section id="patient-ai" aria-labelledby="ia-title" className={card + ' max-w-3xl'}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[#ECEFDF] text-[#617223]" aria-hidden="true"><IconSparkles size={19} /></span>
            <h3 id="ia-title" className="font-serif text-2xl font-semibold text-[#581E4B]">Resumen generado con IA</h3>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#766C72]">
            Un clic generó un borrador ejecutivo (RF-14, ISO/IEC 42001 en diseño). Nada se guarda sin tu aprobación.
          </p>

          {expediente.resumenIA ? (
            <div className="mt-5 rounded-[17px] bg-[#FCFAF2] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={expediente.resumenIA.estado === 'Aprobado y guardado' ? pillExito : pillLavanda}>
                  {expediente.resumenIA.estado === 'Aprobado y guardado' ? <IconCheck size={14} aria-hidden /> : <IconSparkles size={14} aria-hidden />}
                  {expediente.resumenIA.estado}
                </span>
                {expediente.resumenIA.estado === 'Aprobado y guardado' && <small className="text-[11px] text-[#766C72]">Aprobado por {profile.nombre} · solo diseño</small>}
              </div>
              {expediente.resumenIA.estado === 'Aprobado y guardado' ? (
                <p className="mt-3 text-sm leading-relaxed text-[#40373C]">{expediente.resumenIA.texto}</p>
              ) : (
                <>
                  <textarea rows={6} value={borradorIA ?? expediente.resumenIA.texto}
                    onChange={event => setBorradorIA(event.target.value)}
                    aria-label="Editar el borrador del resumen antes de aprobarlo" className={input + ' mt-3'} />
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button type="button" className={primary} onClick={guardarIA}>
                      <IconCheck size={18} aria-hidden /> Aprobar y guardar
                    </button>
                    <button type="button" className="inline-flex min-h-[50px] items-center rounded-[16px] px-3 text-sm font-semibold text-[#581E4B] hover:underline"
                      onClick={() => onChange({ ...expediente, resumenIA: null })}>
                      Descartar borrador
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="mt-5 rounded-[17px] bg-[#FCFAF2] p-4">
              <p className={noteLabel}>LO QUE SE RESUMIRÍA</p>
              <p className="mt-2 text-sm text-[#40373C]">{RESUMEN_IA_EJEMPLO.pregunta}</p>
              <button type="button" className={primary + ' mt-4'} onClick={generarResumenIA}>
                <IconSparkles size={18} aria-hidden /> Generar resumen con IA (1 clic)
              </button>
            </div>
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-[#766C72]">
            Vista de diseño: el texto proviene de un ejemplo fijo. La IA real, su validación de precisión y la aprobación previa a guardar llegan con el backend (RF-14).
          </p>
        </section>
      )}

      <p className="text-[11px] leading-relaxed text-[#766C72]">
        Expediente de ejemplo: notas y diario son ilustrativos, sin registros clínicos reales ni persistencia.
      </p>
    </div>
  )
}
