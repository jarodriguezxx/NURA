# Tareas

- [x] Documentar producto final y requisitos en requirements.md.
- [x] Crear inicioModel.js: agrupar citas, sesiones y pendientes por fecha con marcadores por dia.
- [x] Agregar pruebas del modelo con node --test (script test:inicio).
- [x] Crear CalendarioInicio.jsx: rejilla de mes navegable, leyenda y panel del dia seleccionado.
- [x] Integrar el calendario en la seccion Inicio de Dashboard.jsx con pendientes y diario.
- [x] Agregar sesiones programadas a la tarjeta de Mis actividades.
- [x] Verificar lint, build, pruebas y navegacion en navegador (320-1440 px).
- [x] Actualizar frontend/MEMORY.md.

Verificado con datos sinteticos en red y login real de la cuenta demo local, sin escribir en APIs reales: calendario en Inicio con leyenda y rejilla completa, hoy marca el diario pendiente y abre la seccion Diario, dia con cita/Comprobante/cambio, dia con sesion y enlace validado, Ver en Agenda, navegacion de meses con boton Hoy, Mis actividades con fechas y «2 sesiones · proxima», y sin desbordamiento a 390/320 px. Frontend lint PASS sin avisos, build PASS, test:inicio 6/6 y test:agenda 7/7 PASS. Prueba de navegador: `node frontend/tests/calendarioInicio.browser.cjs` (8 grupos).

Despues, con autorizacion del equipo, se aplicaron las migraciones 011–020 de `schedule_db` (respaldo previo) y se sembraron datos sinteticos locales: 4 citas de la cuenta demo (confirmada, pendiente de pago, dos pendientes con contrapropuesta), 40 franjas con tarifas, 4 sesiones del taller «Alimentacion consciente en 7 dias» con inscripcion de la cuenta demo y diario vacio. Verificacion en navegador con datos reales PASS (320–1440 px, sin errores de consola). Estos datos son locales y de prueba; no se escribio en nube ni en APIs de produccion.
