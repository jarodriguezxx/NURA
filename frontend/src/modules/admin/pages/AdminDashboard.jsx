import { useEffect, useState } from 'react'
import { IconShieldCheck, IconUser, IconUsersGroup } from '@tabler/icons-react'
import ReviewModeration from './ReviewModeration.jsx'
import DashboardLayout from '../../../components/DashboardLayout.jsx'
import FacebookFeed from '../../../components/comunidad/FacebookFeed.jsx'
import { createAdminSpecialist, fetchAdminSpecialists, resetAdminSpecialistPassword, setAdminSpecialistEstado, unlinkAdminSpecialistGoogle, updateAdminSpecialist } from '../../../services/perfil.js'
import { formatTelefono, normalizarTelefono, TELEFONO_MENSAJE, telefonoValido } from '../../../services/telefono.js'
import { readDashboardSection, writeDashboardSection } from '../../../services/dashboardSection.js'

const sections = [
  { name: 'Especialistas', icon: IconUser },
  { name: 'Reseñas', icon: IconShieldCheck },
  { name: 'Comunidad', icon: IconUsersGroup },
]
const sectionNames = sections.map(item => item.name)

const cardClass = 'rounded-[26px] border border-[#ECE4E7] bg-white p-6'
const cardTitleClass = 'mt-5 font-serif text-[19px] font-bold leading-[1.25] text-[#40373C]'
const footerClass = 'mt-7 text-center text-xs text-[#796B77]'
const noteLabelClass = 'text-[10px] font-semibold tracking-[0.12em] text-[#617223]'

function validarEspecialista(valores) {
  const errores = {}
  const nombre = (valores.nombre || '').trim()
  if (nombre.length < 2 || nombre.length > 120) errores.nombre = 'Escribe el nombre legal completo (2 a 120 caracteres).'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((valores.correo || '').trim())) errores.correo = 'Escribe un correo electrónico válido.'
  const cedula = (valores.cedula || '').trim()
  if (cedula.length < 5 || cedula.length > 20) errores.cedula = 'Escribe la cédula profesional (5 a 20 caracteres).'
  if (!telefonoValido(valores.telefono)) errores.telefono = TELEFONO_MENSAJE
  return errores
}

const CAMPOS_ALTA = [
  { clave: 'correo', id: 'admin-especialista-correo' },
  { clave: 'nombre', id: 'admin-especialista-nombre' },
  { clave: 'cedula', id: 'admin-especialista-cedula' },
  { clave: 'telefono', id: 'admin-especialista-telefono' },
]

const CAMPOS_EDICION = [
  { clave: 'correo', id: 'admin-edit-correo' },
  { clave: 'nombre', id: 'admin-edit-nombre' },
  { clave: 'cedula', id: 'admin-edit-cedula' },
  { clave: 'telefono', id: 'admin-edit-telefono' },
]

function enfocarError(errores, campos) {
  const primero = campos.find(campo => errores[campo.clave])
  if (primero) document.getElementById(primero.id)?.focus()
}

export default function AdminDashboard({ profile, token, onLogout }) {
  const [section, setSectionState] = useState(() => readDashboardSection(sectionNames, 'Especialistas'))
  function setSection(next) {
    setSectionState(next)
    writeDashboardSection(next, { clearContext: true })
  }
  const [especialistas, setEspecialistas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [alta, setAlta] = useState({ correo: '', rol: 'Nutrióloga', cedula: '', nombre: '', telefono: '', descripcion: '' })
  const [tempPassword, setTempPassword] = useState('')
  const [erroresAlta, setErroresAlta] = useState({})
  const [editando, setEditando] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [erroresEdicion, setErroresEdicion] = useState({})
  const [resetId, setResetId] = useState(null)
  const [resetPassword, setResetPassword] = useState('')

  async function cargar() {
    setCargando(true)
    setError('')
    try {
      const data = await fetchAdminSpecialists(token)
      setEspecialistas(Array.isArray(data) ? data : [])
    } catch (failure) {
      setError(failure?.message || 'No se pudo cargar los especialistas en este momento.')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [token])

  useEffect(() => {
    const restoreSection = () => {
      if (window.location.pathname === '/mi-espacio') setSectionState(readDashboardSection(sectionNames, 'Especialistas'))
    }
    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [])

  async function crearEspecialista(event) {
    event.preventDefault()
    setError('')
    const errores = validarEspecialista({ nombre: alta.nombre, correo: alta.correo, cedula: alta.cedula, telefono: alta.telefono })
    setErroresAlta(errores)
    if (Object.keys(errores).length) {
      enfocarError(errores, CAMPOS_ALTA)
      return
    }
    try {
      const data = await createAdminSpecialist(token, {
        correo: alta.correo,
        rol: alta.rol,
        cedula_profesional: alta.cedula,
        nombre: alta.nombre,
        telefono: normalizarTelefono(alta.telefono),
        descripcion: alta.descripcion || undefined,
      })
      setTempPassword(data?.temp_password || '')
      setAlta({ correo: '', rol: 'Nutrióloga', cedula: '', nombre: '', telefono: '', descripcion: '' })
      setErroresAlta({})
      await cargar()
    } catch (failure) {
      setError(failure?.message || 'No se pudo crear la especialista en este momento.')
    }
  }

  function iniciarEdicion(especialista) {
    setEditando(especialista)
    setErroresEdicion({})
    setEditDraft({
      nombre: especialista.nombre || '',
      correo: especialista.correo || '',
      rol: especialista.rol || 'Nutrióloga',
      cedula_profesional: especialista.cedula_profesional || '',
      telefono: formatTelefono(especialista.telefono),
      descripcion: especialista.descripcion || '',
      estado: Boolean(especialista.estado),
    })
  }

  async function guardarEdicion(event) {
    event.preventDefault()
    if (!editando) return
    setError('')
    const errores = validarEspecialista({ nombre: editDraft.nombre, correo: editDraft.correo, cedula: editDraft.cedula_profesional, telefono: editDraft.telefono })
    setErroresEdicion(errores)
    if (Object.keys(errores).length) {
      enfocarError(errores, CAMPOS_EDICION)
      return
    }
    try {
      await updateAdminSpecialist(token, editando.id_usuario, {
        nombre: editDraft.nombre,
        correo: editDraft.correo,
        rol: editDraft.rol,
        cedula_profesional: editDraft.cedula_profesional,
        telefono: normalizarTelefono(editDraft.telefono),
        descripcion: editDraft.descripcion,
        estado: editDraft.estado,
      })
      setEditando(null)
      setEditDraft(null)
      setErroresEdicion({})
      await cargar()
    } catch (failure) {
      setError(failure?.message || 'No se pudo actualizar la especialista.')
    }
  }

  async function resetearPassword(event) {
    event.preventDefault()
    if (!resetId) return
    setError('')
    try {
      await resetAdminSpecialistPassword(token, resetId, resetPassword)
      setResetId(null)
      setResetPassword('')
      await cargar()
    } catch (failure) {
      setError(failure?.message || 'No se pudo resetear la contraseña.')
    }
  }

  async function desvincularGoogle(especialista) {
    setError('')
    try {
      await unlinkAdminSpecialistGoogle(token, especialista.id_usuario)
      await cargar()
    } catch (failure) {
      setError(failure?.message || 'No se pudo desvincular Google en esta cuenta.')
    }
  }

  async function cambiarEstado(especialista) {
    setError('')
    try {
      await setAdminSpecialistEstado(token, especialista.id_usuario, !especialista.estado)
      await cargar()
    } catch (failure) {
      setError(failure?.message || 'No se pudo actualizar el estado de la especialista.')
    }
  }

  return (
    <DashboardLayout
      subtitle="Administra las especialistas y las publicaciones destacadas de Flor de higo."
      tag="PANEL ADMINISTRATIVO"
      title={section}
      description={section === 'Comunidad' ? 'Destaca las publicaciones públicas que verá la comunidad.' : 'Alta, edición y gobierno de los perfiles de nutricólogas y psicólogas.'}
      sections={sections}
      active={section}
      onSelect={(next) => setSection(next)}
      profile={profile}
      onLogout={onLogout}
    >
      {section === 'Comunidad' && <FacebookFeed token={token} canManage />}
      {section === 'Reseñas' && <ReviewModeration token={token} />}
      {section === 'Especialistas' && (
        <>
          <section className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div>
                <span className={noteLabelClass}>ALTA</span>
                <h2 className={cardTitleClass}>Alta de especialista</h2>
                <p className="mt-2 text-sm text-[#766C72]">El sistema genera una contraseña temporal que la especialista deberá cambiar.</p>
              </div>
              <span className="flex size-11 items-center justify-center rounded-[14px] bg-[#ECEFDF] text-[#617223]"><IconShieldCheck size={20} stroke={1.5} /></span>
            </div>
            {tempPassword ? <p role="status" className="account-status">Contraseña temporal: <strong>{tempPassword}</strong>. La especialista debe cambiarla en su primer acceso.</p> : null}
            {error ? <p role="alert" className="account-error">{error}</p> : null}
            <form onSubmit={crearEspecialista} noValidate className="mt-6 grid max-w-[760px] gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                <label className="account-label" htmlFor="admin-especialista-correo">Correo electrónico</label>
                <input id="admin-especialista-correo" className="account-input" type="email" value={alta.correo} onChange={event => { setAlta({ ...alta, correo: event.target.value }); setErroresAlta(prev => ({ ...prev, correo: undefined })) }} aria-invalid={Boolean(erroresAlta.correo)} aria-describedby={erroresAlta.correo ? 'admin-especialista-correo-error' : undefined} />
                {erroresAlta.correo && <p id="admin-especialista-correo-error" className="account-error">{erroresAlta.correo}</p>}
              </div>
                <div>
                  <label className="account-label" htmlFor="admin-especialista-rol">Rol</label>
                  <select id="admin-especialista-rol" className="account-input" value={alta.rol} onChange={event => setAlta({ ...alta, rol: event.target.value })}>
                    <option value="Nutrióloga">Nutrióloga</option>
                    <option value="Psicóloga">Psicóloga</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="account-label" htmlFor="admin-especialista-nombre">Nombre legal completo</label>
                <input id="admin-especialista-nombre" className="account-input" maxLength={120} value={alta.nombre} onChange={event => { setAlta({ ...alta, nombre: event.target.value }); setErroresAlta(prev => ({ ...prev, nombre: undefined })) }} aria-invalid={Boolean(erroresAlta.nombre)} aria-describedby={erroresAlta.nombre ? 'admin-especialista-nombre-error' : undefined} />
                {erroresAlta.nombre && <p id="admin-especialista-nombre-error" className="account-error">{erroresAlta.nombre}</p>}
              </div>
              <div>
                <label className="account-label" htmlFor="admin-especialista-cedula">Cédula profesional</label>
                <input id="admin-especialista-cedula" className="account-input" maxLength={20} value={alta.cedula} onChange={event => { setAlta({ ...alta, cedula: event.target.value }); setErroresAlta(prev => ({ ...prev, cedula: undefined })) }} aria-invalid={Boolean(erroresAlta.cedula)} aria-describedby={erroresAlta.cedula ? 'admin-especialista-cedula-error' : undefined} />
                {erroresAlta.cedula && <p id="admin-especialista-cedula-error" className="account-error">{erroresAlta.cedula}</p>}
              </div>
              <div>
                <label className="account-label" htmlFor="admin-especialista-telefono">Teléfono de contacto</label>
                <input id="admin-especialista-telefono" className="account-input" type="tel" maxLength={20} placeholder="81-1234-5678" value={alta.telefono} onChange={event => { setAlta({ ...alta, telefono: event.target.value }); setErroresAlta(prev => ({ ...prev, telefono: undefined })) }} aria-invalid={Boolean(erroresAlta.telefono)} aria-describedby={erroresAlta.telefono ? 'admin-especialista-telefono-error' : undefined} />
                {erroresAlta.telefono && <p id="admin-especialista-telefono-error" className="account-error">{erroresAlta.telefono}</p>}
              </div>
              <div>
                <label className="account-label" htmlFor="admin-especialista-descripcion">Breve descripción</label>
                <textarea id="admin-especialista-descripcion" className="account-textarea" rows={4} maxLength={500} value={alta.descripcion} onChange={event => setAlta({ ...alta, descripcion: event.target.value })}></textarea>
              </div>
              <div>
                <button type="submit" className="account-primary">Crear especialista</button>
              </div>
            </form>
          </section>

          <section className={cardClass}>
            <h2 className={cardTitleClass}>Especialistas registradas</h2>
            {cargando ? <p className="mt-4 text-sm text-[#766C72]">Cargando especialistas…</p> : especialistas.length === 0 ? (
              <p className="mt-4 text-sm text-[#766C72]">Todavía no hay especialistas registradas.</p>
            ) : (
              <ul className="mt-5 grid gap-5">
                {especialistas.map(especialista => (
                  <li key={especialista.id_usuario}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="font-serif text-[18px] font-semibold text-[#581E4B]">{especialista.nombre}</h3>
                        <p className="mt-1 text-sm text-[#40373C]">{especialista.rol} · {especialista.correo}</p>
                      </div>
                      <span>{especialista.estado ? 'Activa' : 'Inactiva'}</span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" className="account-secondary" onClick={() => iniciarEdicion(especialista)}>Editar</button>
                      <button type="button" className="account-secondary" onClick={() => { setResetId(especialista.id_usuario); setResetPassword('') }}>Resetear contraseña</button>
                      <button type="button" className="account-secondary" onClick={() => desvincularGoogle(especialista)}>Desvincular Google</button>
                      <button type="button" className="account-secondary" onClick={() => cambiarEstado(especialista)}>Dar de baja / Reactivar</button>
                    </div>
                    {editando?.id_usuario === especialista.id_usuario && editDraft ? (
                      <form onSubmit={guardarEdicion} noValidate className="mt-5 grid max-w-[720px] gap-4 rounded-[16px] border border-[#ECE4E7] p-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="account-label" htmlFor="admin-edit-nombre">Nombre legal completo</label>
                            <input id="admin-edit-nombre" className="account-input" maxLength={120} value={editDraft.nombre} onChange={event => { setEditDraft({ ...editDraft, nombre: event.target.value }); setErroresEdicion(prev => ({ ...prev, nombre: undefined })) }} aria-invalid={Boolean(erroresEdicion.nombre)} aria-describedby={erroresEdicion.nombre ? 'admin-edit-nombre-error' : undefined} />
                            {erroresEdicion.nombre && <p id="admin-edit-nombre-error" className="account-error">{erroresEdicion.nombre}</p>}
                          </div>
                          <div>
                            <label className="account-label" htmlFor="admin-edit-correo">Correo electrónico</label>
                            <input id="admin-edit-correo" className="account-input" type="email" value={editDraft.correo} onChange={event => { setEditDraft({ ...editDraft, correo: event.target.value }); setErroresEdicion(prev => ({ ...prev, correo: undefined })) }} aria-invalid={Boolean(erroresEdicion.correo)} aria-describedby={erroresEdicion.correo ? 'admin-edit-correo-error' : undefined} />
                            {erroresEdicion.correo && <p id="admin-edit-correo-error" className="account-error">{erroresEdicion.correo}</p>}
                          </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="account-label" htmlFor="admin-edit-rol">Rol</label>
                            <select id="admin-edit-rol" className="account-input" value={editDraft.rol} onChange={event => setEditDraft({ ...editDraft, rol: event.target.value })}>
                              <option value="Nutrióloga">Nutrióloga</option>
                              <option value="Psicóloga">Psicóloga</option>
                            </select>
                          </div>
                          <div>
                            <label className="account-label" htmlFor="admin-edit-cedula">Cédula profesional</label>
                            <input id="admin-edit-cedula" className="account-input" maxLength={20} value={editDraft.cedula_profesional} onChange={event => { setEditDraft({ ...editDraft, cedula_profesional: event.target.value }); setErroresEdicion(prev => ({ ...prev, cedula: undefined })) }} aria-invalid={Boolean(erroresEdicion.cedula)} aria-describedby={erroresEdicion.cedula ? 'admin-edit-cedula-error' : undefined} />
                            {erroresEdicion.cedula && <p id="admin-edit-cedula-error" className="account-error">{erroresEdicion.cedula}</p>}
                          </div>
                        </div>
                        <div>
                          <label className="account-label" htmlFor="admin-edit-telefono">Teléfono de contacto</label>
                          <input id="admin-edit-telefono" className="account-input" type="tel" maxLength={20} placeholder="81-1234-5678" value={editDraft.telefono} onChange={event => { setEditDraft({ ...editDraft, telefono: event.target.value }); setErroresEdicion(prev => ({ ...prev, telefono: undefined })) }} aria-invalid={Boolean(erroresEdicion.telefono)} aria-describedby={erroresEdicion.telefono ? 'admin-edit-telefono-error' : undefined} />
                          {erroresEdicion.telefono && <p id="admin-edit-telefono-error" className="account-error">{erroresEdicion.telefono}</p>}
                        </div>
                        <div>
                          <label className="account-label" htmlFor="admin-edit-descripcion">Breve descripción</label>
                          <textarea id="admin-edit-descripcion" className="account-textarea" rows={4} maxLength={500} value={editDraft.descripcion} onChange={event => setEditDraft({ ...editDraft, descripcion: event.target.value })}></textarea>
                        </div>
                        <label className="account-privacy-option">
                          <input type="checkbox" checked={Boolean(editDraft.estado)} onChange={event => setEditDraft({ ...editDraft, estado: event.target.checked })} />
                          <span><strong>Cuenta activa</strong><small>Desactivar aplica una baja lógica sin borrar expedientes ni notas.</small></span>
                        </label>
                        <div className="account-danger-actions">
                          <button type="button" className="account-secondary" onClick={() => { setEditando(null); setEditDraft(null); setErroresEdicion({}); setError('') }}>Cancelar</button>
                          <button type="submit" className="account-primary" disabled={!editDraft.nombre || !editDraft.cedula_profesional}>Guardar cambios</button>
                        </div>
                      </form>
                    ) : null}
                    {resetId === especialista.id_usuario ? (
                      <form onSubmit={resetearPassword} noValidate className="mt-4 grid max-w-[420px] gap-4 rounded-[16px] border border-[#ECE4E7] p-4">
                        <label className="account-label" htmlFor="admin-reset-password">Nueva contraseña temporal</label>
                        <input id="admin-reset-password" className="account-input" type="password" minLength={12} value={resetPassword} onChange={event => setResetPassword(event.target.value)} />
                        <div className="account-danger-actions">
                          <button type="button" className="account-secondary" onClick={() => { setResetId(null); setResetPassword(''); setError('') }}>Cancelar</button>
                          <button type="submit" className="account-primary" disabled={resetPassword.length < 12}>Establecer temporal</button>
                        </div>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      <footer className={footerClass}>Flor de higo · Panel administrativo</footer>
    </DashboardLayout>
  )
}
