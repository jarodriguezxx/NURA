# Tareas

- [x] Documentar producto final y requisitos en requirements.md.
- [x] Extraer el cascaron compartido `components/CalendarioSeccion.jsx` (rejilla, leyenda, detalle, hook `useCalendarioEstado`) y reescribir `CalendarioInicio.jsx` como envoltorio, sin cambiar su comportamiento.
- [x] Crear `profesional/inicio/inicioModelPro.js`: solicitudes, reagendas entrantes, comprobantes, fallos de Meet, cambios de franja y solicitudes de taller, reutilizando el indice del modelo del paciente.
- [x] Crear `profesional/inicio/CalendarioProfesional.jsx` con sus pendientes (contrapropuestas, reagendas, pagos y franjas; refresco de 30 s y al volver la ventana).
- [x] Integrar el calendario en la seccion Inicio de `ProfessionalDashboard.jsx`, debajo de TUS CURSOS, con accesos a Agenda y Citas y a Actividades.
- [x] Agregar pruebas del modelo con node --test (script `test:pro`).
- [x] Agregar la prueba de navegador `tests/calendarioProfesional.browser.cjs` (9 grupos).
- [x] Sembrar datos de prueba locales del especialista (marcadores `id_franja = -1` y `motivo_revision = 'sintetico-nura'`) y verificar con datos reales.
- [x] Verificar lint, build, pruebas unitarias, pruebas de navegador y navegacion en 320-1440 px.
- [x] Actualizar `frontend/MEMORY.md` y `backend/MEMORY.md`.

Verificado con datos sinteticos en red y login real de la cuenta de la especialista local: calendario en Inicio con leyenda de cuatro marcadores, dia con solicitud de taller y acceso a Actividades, dia con solicitud + comprobante, dia con cambio de franja, dia con fallo de Meet, pie con acceso a Agenda y Citas, navegacion de meses y sin errores de consola ni desbordamiento a 390/320 px. Frontend lint PASS, build PASS, test:inicio 6/6, test:agenda 7/7 y test:pro 7/7 PASS.

Despues, con datos reales locales (seed del especialista, workers detenidos): hoy marca la solicitud de taller; el dia siguiente muestra las solicitudes y el comprobante por vencer; los conteos coinciden con el panel Por revisar de Agenda y Citas (2 solicitudes, 1 comprobante, 1 reagenda, 1 cita con fallo de Meet); Ver en Agenda y Citas navega correctamente; sin errores de consola ni desbordamiento a 1440/768/390/320 px. Prueba temporal eliminada tras pasar. Los datos son locales y de prueba; no se escribio en nube ni en APIs de produccion.
