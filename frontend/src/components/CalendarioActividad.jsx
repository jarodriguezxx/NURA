const fecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' })

function AccesoSesion({ sede, enlace }) {
  return (
    <>
      {sede && <span className="block break-words">{sede}</span>}
      {enlace && <a href={enlace} target="_blank" rel="noreferrer" className="block w-fit font-semibold underline underline-offset-4">Abrir enlace de la sesión</a>}
    </>
  )
}

export default function CalendarioActividad({ sesiones, hora, sede, enlace }) {
  if (!sesiones?.length) {
    if (!hora && !sede && !enlace) return null
    return (
      <section className="space-y-1 rounded-xl border border-current/15 p-4 text-sm">
        <h3 className="font-semibold">Horario y acceso</h3>
        {hora && <p>Hora de inicio · <time dateTime={hora}>{hora.slice(0, 5)}</time></p>}
        <AccesoSesion sede={sede} enlace={enlace} />
      </section>
    )
  }

  return (
    <section className="rounded-xl border border-current/15 p-4">
      <h3 className="font-semibold">Calendario de la actividad</h3>
      <ul className="mt-2 divide-y divide-current/10 text-sm">
        {sesiones.map(sesion => (
          <li key={sesion.id ?? sesion.fecha} className="space-y-1 py-2">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <span><time dateTime={sesion.fecha}>{fecha.format(new Date(sesion.fecha + 'T12:00:00'))}</time>
                {sesion.hora && <> · <time dateTime={sesion.hora}>{sesion.hora.slice(0, 5)}</time></>}
              </span>
              <span>{sesion.modalidad}</span>
            </div>
            <AccesoSesion sede={sesion.sede} enlace={sesion.enlace} />
          </li>
        ))}
      </ul>
    </section>
  )
}
