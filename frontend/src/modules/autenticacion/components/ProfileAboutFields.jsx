// Occupation and short description fields, shared by patient and professional profiles.
export default function ProfileAboutFields({ id, values, change, editing, errors = {} }) {
  if (!editing) {
    return <dl className="profile-data">
      <div><dt>A qué te dedicas</dt><dd>{values.ocupacion.trim() || 'Sin definir todavía.'}</dd></div>
      <div><dt>Sobre ti</dt><dd>{values.descripcion.trim() || 'Sin escribir todavía.'}</dd></div>
    </dl>
  }
  return <div className="profile-fields account-about-fields">
    <div>
      <label htmlFor={id + '-ocupacion'}>A qué te dedicas <span className="profile-optional">(opcional)</span></label>
      <input id={id + '-ocupacion'} type="text" maxLength={80}
        placeholder="Por ejemplo: estudiante, docente, fisioterapeuta…"
        value={values.ocupacion} aria-invalid={Boolean(errors.ocupacion)}
        aria-describedby={errors.ocupacion ? id + '-ocupacion-error' : undefined}
        onChange={event => change('ocupacion', event.target.value)} />
      {errors.ocupacion && <p id={id + '-ocupacion-error'} className="profile-error">{errors.ocupacion}</p>}
    </div>
    <div>
      <label htmlFor={id + '-descripcion'}>Breve descripción sobre ti <span className="profile-optional">(opcional)</span></label>
      <textarea id={id + '-descripcion'} rows={4} maxLength={500}
        placeholder="Un par de ideas sobre quién eres y qué te mueve."
        value={values.descripcion} aria-invalid={Boolean(errors.descripcion)}
        aria-describedby={errors.descripcion ? id + '-descripcion-error' : id + '-descripcion-help'}
        onChange={event => change('descripcion', event.target.value)} />
      {errors.descripcion
        ? <p id={id + '-descripcion-error'} className="profile-error">{errors.descripcion}</p>
        : <p id={id + '-descripcion-help'} className="profile-field-help">Hasta 500 caracteres. Solo tú decides con quién compartirla.</p>}
    </div>
  </div>
}
