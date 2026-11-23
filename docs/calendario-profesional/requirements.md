# Calendario del Inicio (especialista)

- Fase 2: aplicar el mismo calendario de solo lectura al panel profesional, dentro de la seccion Inicio (sin nueva entrada de menu) y debajo de la tarjeta TUS CURSOS. Sin cambios de backend ni endpoints nuevos.
- Reutilizar el cascaron compartido `components/CalendarioSeccion.jsx` y su hook `useCalendarioEstado`; `CalendarioProfesional.jsx` construye el indice y aporta `renderCita`, `renderPendiente`, leyenda, marcadores por cita, notas y pie. El modelo (`inicioModelPro.js`) reutiliza `buildDayIndex`, `markerCounts`, `nextSession` y `zoneDayKey` del modelo del paciente para que ambas vistas hablen el mismo idioma.
- Servicios existentes: `listAppointments` (citas propias), `activityCalendar` (sesiones de sus talleres, limite de 42 dias), `listCounterproposals`, `listReagendas`, `listAppointmentPayments`, `listAvailability` (cambio_pendiente por franja) y `fetchWorkshops`.
- Leyenda: cita por aceptar (lila), cita agendada (salvia), sesion de actividad (#375B94) y pendiente (#A02C41).
- Pendientes accionables con dia propio y accesos:
  - Solicitud de cita por aceptar: dia de `solicitud_vence`; excluye nuestras propuestas (contrapropuestas y reagendas), mismas reglas que el panel Por revisar de Agenda y Citas.
  - Reagenda que pide el paciente: dia de `solicitud_vence` de la propuesta.
  - Comprobante en revision vigente: dia de `pago_vence`.
  - Fallo de preparacion de Meet: dia de la cita (solo mientras siga vigente).
  - Cambio de franja en curso: fecha de la franja, marcador informativo.
  - Solicitudes de inscripcion a talleres: pendiente del dia de hoy, con acceso a Actividades.
- El pie muestra Ver en Agenda y Citas cuando el dia tiene citas o pendientes de agenda, y Ver en Actividades cuando solo hay solicitudes de taller.
- Estados de carga, error y vacio por fuente; refresco cada 30 segundos y al volver la ventana, como en Agenda y Citas. JWT en memoria, validado en servidor.
- Conservar lenguaje visual NURA, accesibilidad (etiqueta por dia, seleccion visible, aria-live en el detalle) y layout 320-1440 px sin desbordamientos.

## Limitaciones conocidas

- `GET /api/v1/workshops` no filtra por `creada_por` ni expone esa columna, asi que el conteo de solicitudes es la suma de todos los talleres visibles para la especialista (misma convencion que TUS CURSOS y TalleresAdmin). Con una sola cuenta de especialista en el demo el resultado es identico.
- El calendario replica el filtro de solicitudes de Agenda: si una cita original sigue `pendiente` tras una contrapropuesta se muestra como solicitud por aceptar (el flujo real del backend la cancela; en los datos locales de prueba de fase 1 permanece pendiente por el seed).

## Verificacion

- `npm --prefix frontend run lint`, `npm --prefix frontend run build`, `npm --prefix frontend run test:inicio`, `test:agenda` y `test:pro` sin regresiones.
- `node frontend/tests/calendarioInicio.browser.cjs` (8 grupos) y `node frontend/tests/calendarioProfesional.browser.cjs` (9 grupos) con Edge/Playwright.
- Navegador con datos reales de la cuenta `nutriologa@nura.com` y el seed local del especialista: hoy con solicitud de taller, vencimientos, cambio de franja, fallo de Meet, conteos equivalentes al panel Por revisar de la agenda, en 320/390/768/1440 px y sin errores de consola.
- No escribir en APIs reales ni exponer datos de pacientes.
