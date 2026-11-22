# Calendario del Inicio (paciente)

- Agregar en la seccion Inicio del dashboard del paciente un calendario de solo lectura que sincroniza por fecha las citas de la agenda, las sesiones de las actividades inscritas y los pendientes accionables.
- Reutilizar los servicios y helpers existentes: `listAppointments`, `activityCalendar` (limite de 42 dias por consulta), `listCounterproposals`, `listReagendas`, `listDiary` y `agendaModel.js`. No se agregan endpoints ni se modifica el backend.
- La rejilla del mes se navega con meses anterior/siguiente y boton Hoy; hoy queda resaltado y el mes en curso es el punto de partida. Los meses futuros son el enfoque principal; retroceder es solo contexto con las citas ya cargadas.
- Cada dia muestra indicadores con leyenda: citas (por especialidad), sesiones de actividades, vencimientos de pago o cambios y registro del diario pendiente (solo hoy).
- Al seleccionar un dia se lista su contenido en solo lectura: citas con titulo, especialista, hora y estado; sesiones con nombre, tipo, modalidad, hora de Mazatlan, sede y enlace validado; pendientes con su vencimiento y accesos. Las acciones de cita se realizan en la seccion Agenda mediante el boton Ver en Agenda.
- Estados de carga, error y vacio por fuente: un fallo no bloquea el resto del calendario. Refresco al volver la ventana y cada 30 segundos mientras esta visible, como en Agenda.
- Conservar el lenguaje visual de NURA, accesibilidad (etiqueta por dia, seleccion visible, aria-live en el detalle) y layout 320-1440 px sin desbordamientos.
- En Mis actividades, la tarjeta de cada taller agrega las sesiones programadas (total y proxima fecha con modalidad) junto a las fechas de inicio y fin que ya muestra; el detalle conserva CalendarioActividad.
- Alcance solo paciente por ahora; el panel profesional es una fase posterior.

## Verificacion

- `npm --prefix frontend run lint`, `npm --prefix frontend run build` y `npm --prefix frontend run test:agenda` sin regresiones, mas las pruebas nuevas del modelo del inicio.
- Navegador con cuenta demo: Inicio, navegacion de meses, seleccion de dia con citas/sesiones/pendientes, Ver en Agenda, diario, Mis actividades con sesiones, en 320/390/600/1440 px.
- No escribir en APIs reales ni exponer datos de pacientes.
