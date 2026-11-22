import { useRef, useState } from 'react'
import { IconChevronDown, IconPlus, IconX } from '@tabler/icons-react'
import CalendarioActividad from '../../../components/CalendarioActividad.jsx'
import { precioActividad } from '../../../components/precioActividad.js'
import { createWorkshop, updateWorkshop } from '../../../services/talleres.js'

const card = 'rounded-[26px] border border-[#ECE4E7] bg-white p-5 sm:p-6'
const primary = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] bg-[#581E4B] px-6 text-sm font-semibold text-white transition hover:bg-[#71305F] disabled:cursor-not-allowed disabled:opacity-60'
const ghost = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-[#D6CDD3] px-5 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2]'
const input = 'w-full rounded-[12px] border border-[#D6CDD3] bg-[#FFFEFD] px-3 py-2.5 text-sm text-[#40373C] outline-none focus:border-[#7A426E]'
const label = 'mb-1.5 block text-[12px] font-semibold text-[#40373C]'
const errorClass = 'rounded-[12px] border border-[#E4C3C9] bg-[#FCF1F3] px-4 py-3 text-[13px] text-[#8B2C41]'
const chip = 'inline-flex items-center gap-1.5 rounded-full bg-[#EDE5F7] px-3 py-1.5 text-[12px] font-semibold text-[#5B3E8A]'

export const TIPOS_PROGRAMA = ['Curso', 'Taller', 'Evento', 'Conferencia']
const MIXTA = 'En línea y presencial'
const VACIO_TALLER = { tipo_programa: 'Curso', numero_sesiones: '', hora_inicio: '', ponente: '',
                              nombre: '', descripcion: '', costo: '', precio: '', fecha_pago_inicio: '', fecha_pago_fin: '', sede: '', enlace: '', palabras_clave: [], fecha_inicio: '', fecha_fin: '',
                              modalidad: 'En línea', cupo_maximo: 10, estado: 'Borrador' }

function iso(valor) {
  return valor ? String(valor).slice(0, 10) : ''
}

// Duration between the two dates, shown as weeks (or days when it is short).
function duracion(inicio, fin) {
  if (!inicio || !fin) return null
  const a = new Date(inicio)
  const b = new Date(fin)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return null
  const dias = Math.round((b - a) / 86400000)
  if (dias === 0) return 'Un mismo día'
  if (dias < 14) return `${dias} días`
  return `≈ ${Math.round(dias / 7)} semanas`
}

// Shared create/edit form for one workshop. taller === null means "create".
export default function TallerForm({ token, taller, onGuardado, onCancel }) {
  const [datos, setDatos] = useState(() => taller
    ? { ...VACIO_TALLER, nombre: taller.nombre, descripcion: taller.descripcion || '',
        palabras_clave: (taller.palabras_clave || []).slice(),
        fecha_pago_inicio: iso(taller.fecha_pago_inicio), fecha_pago_fin: iso(taller.fecha_pago_fin),
        fecha_inicio: iso(taller.fecha_inicio),
        fecha_fin: iso(taller.fecha_fin), modalidad: taller.modalidad, cupo_maximo: taller.cupo_maximo,
        estado: taller.estado, tipo_programa: taller.tipo_programa || 'Curso',
        numero_sesiones: taller.numero_sesiones ?? '', hora_inicio: taller.hora_inicio?.slice(0, 5) || '',
        ponente: taller.ponente || '', sede: taller.sede || '', enlace: taller.enlace || '',
        costo: taller.precio_centavos == null ? '' : taller.precio_centavos === 0 ? 'gratis' : 'pago',
        precio: taller.precio_centavos > 0 ? (taller.precio_centavos / 100).toFixed(2) : '' }
    : { ...VACIO_TALLER })
  const [sesiones, setSesiones] = useState(() => {
    const calendario = taller?.calendario?.length ? taller.calendario : [
      { fecha: '', modalidad: 'En línea' },
      { fecha: '', modalidad: 'Presencial' },
    ]
    return calendario.map((sesion, id) => ({ ...sesion, id }))
  })
  const siguienteSesion = useRef(sesiones.length)
  const [borrador, setBorrador] = useState('') // keyword typed but not committed yet
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const mixta = datos.modalidad === MIXTA
  const { costo, precio, ...campos } = datos
  const precioCentavos = costo === 'gratis' ? 0 : costo === 'pago' && precio
    ? Math.round(Number(precio) * 100) : null
  const variasSesiones = ['Curso', 'Taller'].includes(datos.tipo_programa)
  const primerInicio = mixta ? sesiones.map(sesion => sesion.fecha).filter(Boolean).sort()[0] : datos.fecha_inicio
  const cambiar = campo => event => setDatos(previo => ({ ...previo, [campo]: event.target.value }))

  function cambiarSesion(id, campo, valor) {
    setSesiones(previas => previas.map(sesion => sesion.id === id ? { ...sesion, [campo]: valor } : sesion))
  }

  function agregarSesion() {
    const nueva = { id: siguienteSesion.current++, fecha: '', modalidad: 'En línea' }
    setSesiones(previas => [...previas, nueva])
  }

  // Keywords behave like chips: Enter or comma commits, backspace on empty removes the last.
  function agregarPalabra() {
    const palabra = borrador.trim().replace(/,+$/, '').slice(0, 30)
    setBorrador('')
    if (!palabra || datos.palabras_clave.length >= 10) return
    if (datos.palabras_clave.some(guardada => guardada.toLowerCase() === palabra.toLowerCase())) return
    setDatos(previo => ({ ...previo, palabras_clave: [...previo.palabras_clave, palabra] }))
  }

  function quitarPalabra(palabra) {
    setDatos(previo => ({ ...previo, palabras_clave: previo.palabras_clave.filter(guardada => guardada !== palabra) }))
  }

  async function guardar(event) {
    event.preventDefault()
    setError('')
    if (mixta && new Set(sesiones.map(sesion => sesion.fecha)).size !== sesiones.length) {
      setError('Asigna una sola modalidad a cada fecha.')
      return
    }
    if (mixta && new Set(sesiones.map(sesion => sesion.modalidad)).size !== 2) {
      setError('Agrega al menos una fecha en línea y una presencial.')
      return
    }
    if (datos.costo === 'pago' && datos.fecha_pago_fin && primerInicio && datos.fecha_pago_fin > primerInicio) {
      setError('La fecha límite de pago no puede ser posterior al inicio de la actividad.')
      return
    }
    setGuardando(true)
    const payload = {
      ...campos,
      precio_centavos: precioCentavos,
      fecha_pago_inicio: datos.costo === 'pago' ? datos.fecha_pago_inicio || null : null,
      fecha_pago_fin: datos.costo === 'pago' ? datos.fecha_pago_fin || null : null,
      sede: datos.modalidad === 'Presencial' ? datos.sede.trim() || null : null,
      enlace: datos.modalidad === 'En línea' ? datos.enlace.trim() || null : null,
      nombre: datos.nombre.trim(),
      descripcion: (datos.descripcion || '').trim() || null,
      palabras_clave: datos.palabras_clave,
      fecha_inicio: mixta ? null : datos.fecha_inicio || null,
      fecha_fin: !mixta && variasSesiones ? datos.fecha_fin || null : null,
      numero_sesiones: !mixta && variasSesiones && datos.numero_sesiones ? Number(datos.numero_sesiones) : null,
      hora_inicio: mixta ? null : datos.hora_inicio || null,
      ponente: datos.tipo_programa === 'Conferencia' ? datos.ponente.trim() || null : null,
      cupo_maximo: Number(datos.cupo_maximo),
      calendario: mixta ? sesiones.map(({ fecha, modalidad, hora, sede, enlace }) => ({
        fecha, modalidad, hora: hora || null,
        sede: modalidad === 'Presencial' ? sede?.trim() || null : null,
        enlace: modalidad === 'En línea' ? enlace?.trim() || null : null,
      })) : [],
      estado: datos.estado,
    }
    try {
      const guardado = taller ? await updateWorkshop(token, taller.id, payload) : await createWorkshop(token, payload)
      onGuardado({ ...taller, ...guardado })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setGuardando(false)
    }
  }

  const duracionTexto = duracion(datos.fecha_inicio, datos.fecha_fin)

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <section className={card + ' min-w-0'}>
        <h2 className="font-serif text-2xl font-semibold text-[#581E4B]">
          {taller ? 'Editar actividad' : 'Crear actividad'}
        </h2>
        <form onSubmit={guardar} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="taller-tipo">Tipo de actividad</label>
            <select id="taller-tipo" value={datos.tipo_programa} onChange={cambiar('tipo_programa')} className={input}>
              {TIPOS_PROGRAMA.map(tipo => <option key={tipo}>{tipo}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="taller-nombre">Nombre</label>
            <input id="taller-nombre" required minLength={3} maxLength={120} value={datos.nombre}
              onChange={cambiar('nombre')} className={input} placeholder="Ej. Alimentación consciente" />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="taller-descripcion">Descripción</label>
            <textarea id="taller-descripcion" rows={3} maxLength={2000} value={datos.descripcion}
              onChange={cambiar('descripcion')} className={input} placeholder="¿De qué trata la actividad?" />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="taller-palabras">Palabras clave</label>
            <div className="flex gap-2">
              <input id="taller-palabras" maxLength={30} value={borrador}
                onChange={event => setBorrador(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ',') {
                    event.preventDefault() // never submit the course form from here
                    agregarPalabra()
                  }
                  if (event.key === 'Backspace' && !borrador && datos.palabras_clave.length) {
                    quitarPalabra(datos.palabras_clave[datos.palabras_clave.length - 1])
                  }
                }}
                onBlur={agregarPalabra}
                className={input}
                placeholder={datos.palabras_clave.length >= 10 ? 'Máximo 10 palabras clave' : 'Ej. apetito, ansiedad, comida consciente…'} />
              <button type="button" onClick={agregarPalabra} disabled={!borrador.trim()}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-[12px] border border-[#D6CDD3] px-4 text-sm font-semibold text-[#581E4B] hover:bg-[#FCFAF2] disabled:opacity-50">
                <IconPlus size={15} aria-hidden /> Agregar
              </button>
            </div>
            {datos.palabras_clave.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {datos.palabras_clave.map(palabra => (
                  <li key={palabra}>
                    <span className={chip}>
                      {palabra}
                      <button type="button" onClick={() => quitarPalabra(palabra)}
                        aria-label={`Quitar la palabra clave ${palabra}`}
                        className="grid size-4 place-items-center rounded-full hover:bg-white/70">
                        <IconX size={12} aria-hidden />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <small className="mt-1.5 block text-[11px] leading-relaxed text-[#766C72]">
              Añade palabras clave con Enter o coma ({datos.palabras_clave.length}/10): las verá la paciente junto a
              la descripción de la actividad.
            </small>
          </div>
          {datos.tipo_programa === 'Conferencia' && (
            <div className="sm:col-span-2">
              <label className={label} htmlFor="taller-ponente">Ponente</label>
              <input id="taller-ponente" maxLength={120} value={datos.ponente}
                onChange={cambiar('ponente')} className={input} />
            </div>
          )}
          <div>
            <label className={label} htmlFor="taller-modalidad">Modalidad</label>
            <select id="taller-modalidad" value={datos.modalidad} onChange={cambiar('modalidad')} className={input}>
              <option>En línea</option><option>Presencial</option><option>En línea y presencial</option>
            </select>
          </div>
          <div>
            <label className={label} htmlFor="taller-cupo">Cupo total</label>
            <input id="taller-cupo" type="number" min={1} max={100} required value={datos.cupo_maximo}
              onChange={cambiar('cupo_maximo')} className={input} />
          </div>
          <fieldset className="grid gap-4 rounded-xl border border-[#ECE4E7] p-4 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-[#581E4B]">Costo y fechas de pago</legend>
          <div>
            <label className={label} htmlFor="taller-costo">Costo por persona</label>
            <select id="taller-costo" value={datos.costo} onChange={cambiar('costo')} required={!taller} className={input}>
              <option value="">{taller ? 'Por confirmar' : 'Selecciona el costo'}</option>
              <option value="gratis">Gratuita</option>
              <option value="pago">De pago</option>
            </select>
          </div>
          {datos.costo === 'pago' && (
            <div>
              <label className={label} htmlFor="taller-precio">Precio en pesos mexicanos</label>
              <input id="taller-precio" type="number" min="0.01" max="999999.99" step="0.01" required
                value={datos.precio} onChange={cambiar('precio')} className={input} />
            </div>
          )}
            {datos.costo === 'pago' && <>
              <div>
                <label className={label} htmlFor="taller-pago-inicio">Inicio de pagos</label>
                <input id="taller-pago-inicio" type="date" className={input} value={datos.fecha_pago_inicio}
                  max={datos.fecha_pago_fin || primerInicio || undefined} required={datos.estado === 'Publicado'} onChange={cambiar('fecha_pago_inicio')} />
              </div>
              <div>
                <label className={label} htmlFor="taller-pago-fin">Fecha límite de pago</label>
                <input id="taller-pago-fin" type="date" className={input} value={datos.fecha_pago_fin}
                  min={datos.fecha_pago_inicio || undefined} max={primerInicio || undefined}
                  required={datos.estado === 'Publicado'} onChange={cambiar('fecha_pago_fin')} />
              </div>
              <p className="text-xs leading-relaxed text-[#766C72] sm:col-span-2">La fecha límite incluye todo ese día, en horario de Mazatlán, y no debe ser posterior al inicio de la actividad. Las nuevas reservas usarán este periodo; las ya aprobadas conservan su plazo.</p>
            </>}
          </fieldset>
          <fieldset className="grid gap-4 rounded-xl border border-[#ECE4E7] p-4 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-[#581E4B]">Fechas de la actividad</legend>
          {!mixta && (
            <>
              <div>
                <label className={label} htmlFor="taller-inicio">{variasSesiones ? "Fecha de inicio" : "Fecha"}</label>
                <input id="taller-inicio" type="date" min={datos.costo === 'pago' ? datos.fecha_pago_fin || undefined : undefined} required={datos.costo === 'pago' && datos.estado === 'Publicado'} value={datos.fecha_inicio} onChange={cambiar('fecha_inicio')} className={input} />
              </div>
              {variasSesiones ? (
                <>
                  <div>
                    <label className={label} htmlFor="taller-fin">Fecha de cierre</label>
                    <input id="taller-fin" type="date" min={datos.fecha_inicio || undefined}
                      value={datos.fecha_fin} onChange={cambiar('fecha_fin')} className={input} />
                    {duracionTexto && <small className="mt-1 block text-[#766C72]">{duracionTexto}</small>}
                  </div>
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor="taller-sesiones">Número de sesiones (opcional)</label>
                    <input id="taller-sesiones" type="number" min={1} max={100} value={datos.numero_sesiones}
                      onChange={cambiar('numero_sesiones')} className={input} />
                  </div>
                </>
              ) : null}
              <div>
                <label className={label} htmlFor="taller-hora">Hora de inicio</label>
                <input id="taller-hora" type="time" value={datos.hora_inicio}
                  onChange={cambiar('hora_inicio')} className={input} />
              </div>
              <CampoAcceso id="taller-acceso" modalidad={datos.modalidad} sede={datos.sede} enlace={datos.enlace}
                onChange={(campo, valor) => setDatos(previo => ({ ...previo, [campo]: valor }))} />
            </>
          )}
          {mixta && (
            <fieldset className="space-y-3 rounded-xl border border-[#ECE4E7] p-4 sm:col-span-2">
              <legend className="px-1 text-sm font-semibold text-[#581E4B]">Fechas por modalidad</legend>
              <p className="text-sm text-[#766C72]">El mismo grupo participa en todas las fechas.</p>
              {sesiones.map((sesion, indice) => (
                <div key={sesion.id} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-xl bg-[#FCFAFB] p-3 sm:grid-cols-[1fr_1fr_auto]">
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <label className={label} htmlFor={'sesion-fecha-' + sesion.id}>Fecha {indice + 1}</label>
                    <input id={'sesion-fecha-' + sesion.id} type="date" className={input} min={datos.costo === 'pago' ? datos.fecha_pago_fin || undefined : undefined} required value={sesion.fecha}
                      onChange={evento => cambiarSesion(sesion.id, 'fecha', evento.target.value)} />
                  </div>
                  <div className="min-w-0">
                    <label className={label} htmlFor={'sesion-modalidad-' + sesion.id}>Modalidad</label>
                    <select id={'sesion-modalidad-' + sesion.id} className={input} value={sesion.modalidad}
                      onChange={evento => cambiarSesion(sesion.id, 'modalidad', evento.target.value)}>
                      <option>En línea</option><option>Presencial</option>
                    </select>
                  </div>
                  <button type="button" aria-label={'Quitar fecha ' + (indice + 1)}
                    disabled={sesiones.length <= 2} className="grid size-10 place-items-center rounded-xl border border-[#D6CDD3] text-[#581E4B] disabled:opacity-40"
                    onClick={() => setSesiones(previas => previas.filter(item => item.id !== sesion.id))}>
                    <IconX size={16} aria-hidden />
                  </button>
                  <div className="col-span-2 sm:col-span-1">
                    <label className={label} htmlFor={'sesion-hora-' + sesion.id}>Hora</label>
                    <input id={'sesion-hora-' + sesion.id} type="time" className={input}
                      value={sesion.hora?.slice(0, 5) || ''}
                      onChange={evento => cambiarSesion(sesion.id, 'hora', evento.target.value)} />
                  </div>
                  <div className="col-span-2">
                    <CampoAcceso id={'sesion-acceso-' + sesion.id} modalidad={sesion.modalidad}
                      sede={sesion.sede} enlace={sesion.enlace}
                      onChange={(campo, valor) => cambiarSesion(sesion.id, campo, valor)} />
                  </div>
                </div>
              ))}
              <button type="button" className={ghost} disabled={sesiones.length >= 100} onClick={agregarSesion}>
                <IconPlus size={16} aria-hidden /> Agregar fecha
              </button>
            </fieldset>
          )}
          </fieldset>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="taller-estado">Estado</label>
            <select id="taller-estado" value={datos.estado} onChange={cambiar('estado')} className={input}>
              <option>Borrador</option><option>Publicado</option><option>Cerrado</option>
            </select>
          </div>
          {error && <p role="alert" className={errorClass + ' sm:col-span-2'}>{error}</p>}
          <details className="group rounded-xl border border-[#ECE4E7] p-4 sm:col-span-2 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-[#581E4B]">
              Vista previa <IconChevronDown size={17} className="group-open:rotate-180" aria-hidden />
            </summary>
            <VistaPreviaFormulario datos={datos} sesiones={mixta ? sesiones : []} precioCentavos={precioCentavos} />
          </details>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3 border-t border-[#ECE4E7] pt-4">
            <button type="submit" className={primary} disabled={guardando}>
              {guardando ? 'Guardando…' : taller ? 'Guardar cambios' : 'Crear actividad'}
            </button>
            <button type="button" className={ghost} onClick={onCancel} disabled={guardando}>Cancelar</button>
          </div>
        </form>
      </section>
      <aside className={card + ' hidden lg:sticky lg:top-24 lg:block'} aria-label="Vista previa">
        <h3 className="font-serif text-xl font-semibold text-[#581E4B]">Vista previa</h3>
        <VistaPreviaFormulario datos={datos} sesiones={mixta ? sesiones : []} precioCentavos={precioCentavos} />
      </aside>
    </div>
  )
}

function CampoAcceso({ id, modalidad, sede, enlace, onChange }) {
  const presencial = modalidad === 'Presencial'
  const campo = presencial ? 'sede' : 'enlace'
  return (
    <div>
      <label className={label} htmlFor={id}>{presencial ? 'Sede o dirección' : 'Enlace para inscritas'}</label>
      <input id={id} type={presencial ? 'text' : 'url'} maxLength={presencial ? 250 : 2000}
        placeholder={presencial ? undefined : 'https://'} className={input}
        value={(presencial ? sede : enlace) || ''} onChange={evento => onChange(campo, evento.target.value)} />
    </div>
  )
}

function VistaPreviaFormulario({ datos, sesiones, precioCentavos }) {
  const fechas = sesiones.filter(sesion => sesion.fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(({ id, fecha, hora, modalidad, sede }) => ({ id, fecha, hora, modalidad, sede: modalidad === 'Presencial' ? sede : null }))
  return (
    <div className="mt-4 space-y-4 break-words text-sm text-[#40373C]">
      <div className="flex flex-wrap gap-2">
        <span className={chip}>{datos.tipo_programa}</span>
        <span className={chip}>{datos.estado}</span>
      </div>
      <p className="font-serif text-xl font-semibold text-[#581E4B]">{datos.nombre.trim() || 'Nombre de la actividad'}</p>
      <ul className="space-y-1">
        <li>{datos.modalidad}</li>
        {datos.cupo_maximo && <li>{datos.cupo_maximo} lugares en total</li>}
        <li>{precioActividad(precioCentavos)}</li>
        {datos.costo === 'pago' && datos.fecha_pago_inicio && datos.fecha_pago_fin && <li>
          Pagos: {new Date(datos.fecha_pago_inicio + 'T12:00:00').toLocaleDateString('es-MX')} al {new Date(datos.fecha_pago_fin + 'T12:00:00').toLocaleDateString('es-MX')}
        </li>}
        {datos.modalidad !== MIXTA && datos.fecha_inicio && (
          <li>{new Date(datos.fecha_inicio + 'T12:00:00').toLocaleDateString('es-MX', { dateStyle: 'long' })}</li>
        )}
      </ul>
      <CalendarioActividad sesiones={fechas} hora={datos.modalidad !== MIXTA ? datos.hora_inicio : null}
        sede={datos.modalidad === 'Presencial' ? datos.sede : null} />
    </div>
  )
}
