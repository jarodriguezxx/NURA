# Memoria: frontend

- 22 nov: eliminar cursos sin historial mediante DELETE transaccional y confirmacion en tarjetas; bloquea solicitudes, pagos, evidencias, chat y recordatorios. Drive se conserva por archivos compartidos. Sin migraciones; 29 pruebas de cursos, smoke, lint/build y navegador 390/1440px PASS. Ver docs/eliminar-cursos/operacion.md.
- 22 nov: por peticion del usuario retirado el recuadro de Groq del formulario; funcionamiento y revision previa conservados.
- 22 nov: resumen IA preparado con Groq (GPT OSS 20B verificado en catalogo real), clave solo servidor, borrador revisable y sin guardado automatico; Ollama local conservado. 9 pruebas cloud, smoke/diary aislados, lint/build y navegador 390/1440px PASS. Sin migraciones; ver docs/resumen-ia-groq/operacion.md.
- 22 nov: rechazo de reagenda se distingue de cancelacion: aviso compartido con fecha y pago original, historial paciente y ultimo rechazo profesional. API agrega estado/horario/pago original al listado autorizado. 166 Python, 10 Node y navegador ambos perfiles PASS; sin migraciones, publicacion por develop.
- 22 nov: revisados calendarios de Antonio (a6beb8b/9008d76). Modelos 6+7 y navegadores 8+9 grupos PASS, Agenda 8 y lint/build PASS; no nuevas migraciones. Agenda local apagada se inicio manualmente junto a Vite; APIs reales 200. Publicacion mediante revision propia del propietario, sin reescribir autores. Ver docs/revision-calendarios/operacion.md.
- 21 nov: TallerForm ordena costo/fechas de pago antes de fechas de actividad; fechas en vista previa y al editar. PagoActividad muestra apertura y bloquea comprobante anticipado. Lint/build y formulario 390/1440 px PASS; publicacion por develop.
- 21 nov: Olvidaste tu contrasena abre recuperacion real; pagina de nueva contrasena maneja enlaces por fragmento, confirmacion y reapertura en la misma pestaña. Agenda guarda preferencias de correo y acepta ?cita= al iniciar sesion. Lint/build y 8 pruebas PASS; publicacion por develop.
## Estado actual
- Agenda paciente movil: pendientes accionables, proxima cita con detalles, calendario y dia seleccionado compacto. Escritorio conserva columnas; verificacion sintetica a 320/390/600/1440 px, acciones y permisos existentes conservados.
- Diario: formulario de registro y confirmacion sin bloque introductorio; inicio sin bloque introductorio, dos tarjetas compactas completamente pulsables para registro e historial; contador conservado. Layout 320-1280 px y navegacion verificados con datos simulados; lint/build PASS.
- Menu inferior: botones de 96 px, etiquetas completas en dos lineas y desplazamiento horizontal con indicador. Layout 320-767 px, seleccion y escritorio verificados con APIs simuladas; lint/build PASS.
- Acceso: hasta 680 px se ocultan introduccion y burbujas; formulario primero, campos de 16 px y titulo principal enfocable. Escritorio conserva introduccion. Layout 320-1440 px, validaciones, contrasena y regreso verificados; Google simulado en la vista previa, sin login real.
- Portada: hasta 900 px, cabecera compacta con menu desplegable y acceso dentro; Escape devuelve el foco. Verificados 320-1440 px, enlaces y ausencia de desbordamiento; lint/build PASS.
- Publicación de prueba en https://nura-zeta.vercel.app con APIs locales por túneles Cloudflare. Las rutas /backend y /agenda-api conservan el mismo origen del navegador. Los túneles rápidos requieren actualizar destinos y desplegar al reiniciarse. Google exige autorizar este origen en Cloud Console.
- Integrados el Foro y la moderación de Comunidad, el historial de cursos cerrados, la creación de nuevas ediciones y la exportación del dossier a PDF.
- 14 nov 2026: decisión con la clienta: el reorden es **solo flechas ↑↓**; se quitó el asa de arrastre por redundancia. No reintroducir el drag HTML5 (`arrastrando`, `sobre`, `soltarActividad` ni `IconGripVertical` quedaron eliminados a propósito).
- 15 nov 2026: `TallerDetalle.jsx` suma el botón «Exportar a PDF» (dossier de auditoría): visible siempre (también en Cerrado), muestra «Abrir en Drive» y la fecha de la última generación cuando `taller.dossier_generada_en` existe. La regeneración automática del dossier es del backend; el frontend solo tiene el botón manual (`exportDossier` → `POST /api/v1/workshops/{id}/dossier`).
- Los calendarios muestran citas y sesiones de actividades, y actualizan citas al volver a la ventana y cada 30 segundos mientras está visible. La vista paciente marca días reservables para la especialista seleccionada.
- Citas y notas abre el detalle desde Agenda o Pacientes. El formulario de la nota es visible en el detalle, incluso con pago pendiente. Conserva las notas generales y de agendas anteriores.
- Citas profesional compacta los pendientes, separa los contadores y abre detalles con pago, reagenda y acceso protegido a Meet.
- Los horarios adicionales empiezan vacíos. El formulario valida horarios repetidos o cruzados del mismo día antes de enviar.
- El aviso de disponibilidad profesional distingue guardado completo o parcial y explica los horarios rechazados con fechas, horas y acciones en español.
- La agenda paciente/profesional integra el contrato 2B: solicitudes y contrapropuestas, decisiones, cancelación, reagendas individuales, consultorio fijo, franjas y cambios multi-cita.
- Verificación E2E 2B en entorno aislado (12 nov 2026): 38 comprobaciones de navegador y worker de consenso; cambio multi-cita quedó `aplicado`. Sin datos reales ni eventos Meet.
- Las franjas nuevas no cargan modalidades ni ubicación; el paciente elige modalidad y el consultorio profesional es único.
- La repetición de disponibilidad se materializa en fechas dentro de un período finito; no implica una regla semanal indefinida.
- La agenda profesional tiene tres secciones: Citas (con sesiones), Mi disponibilidad (franjas y horas libres) y Definir disponibilidad (alta de franjas, tarifa y consultorio). Los atajos conservan la fecha seleccionada.
- La disponibilidad semanal se configura con cuadros seleccionables para los días y bloques compactos solo para los días activos; el estado y contrato de guardado no cambian.
- Los pendientes de la agenda se abren por tipo en una fila compacta.
- La creación de nuevas disponibilidades fija la duración de cada cita en 60 minutos y ya no muestra un control para modificarla; editar un cambio de franja existente conserva su campo de duración.
- Al cambiar una franja guardada, el formulario aparece en un diálogo modal nativo; Escape y Cancelar lo cierran y se conserva el retorno de foco.
- La edición de tarifa y dirección enfoca el campo y confirma al guardar. Si falla la carga inicial, se ofrece reintentar antes de mostrar los controles de edición.
- Verificados `npm --prefix frontend run test:agenda`, `lint` y `build`; el build conserva el aviso de chunk mayor de 500 kB.
- 21 nov 2026: calendario de solo lectura en la sección Inicio del paciente (`inicio/CalendarioInicio.jsx` + `inicioModel.js`): agrupa por fecha con zona IANA de la agenda (`zoneDayKey`), pendientes de pago/cambios/diario y «Ver en Agenda»; `safeLink` exportado y `loading` añadido a `useActivitySessions`. Mis actividades muestra total y próxima sesión. `test:inicio` 6/6 y `tests/calendarioInicio.browser.cjs` 8 grupos PASS (primero con agenda simulada en red). Rejilla con `flex-wrap` en la fila de meses: sin él, 320 px desbordaba 32 px. Posteriormente la agenda local se migró y se sembraron datos sintéticos (4 citas, contrapropuesta, 4 sesiones, diario vacío): verificación en navegador con datos reales PASS, 320–1440 px.
- 21 nov 2026 (fase 2): el cascarón vive en `components/CalendarioSeccion.jsx` (rejilla + hook `useCalendarioEstado`) y `CalendarioInicio.jsx` es un envoltorio; el panel profesional usa `profesional/inicio/{CalendarioProfesional.jsx,inicioModelPro.js}` con marcadores lila/salvia/rojo, pendientes (solicitud, reagenda entrante, comprobante, fallo de Meet, cambio de franja, solicitudes de taller) y accesos a Agenda y Citas/Actividades. `test:pro` 7/7 y `tests/calendarioProfesional.browser.cjs` 9 grupos PASS; conteos coinciden con el panel «Por revisar» de la agenda. Doc en `docs/calendario-profesional/`.

## Decisiones y errores a evitar
- Mantener el lenguaje visual de NURA y la zona IANA local en las horas.
- Los vencimientos, permisos y conflictos son autoridad de la API; tras error de red no reintentar escrituras automáticamente.
- No presentar una cita pendiente como confirmada ni un retiro de Meet como finalizado si requiere verificación.
- No editar cambios paralelos del backend al trabajar en la agenda.
- En `TallerDetalle.jsx` la bandera `cerrado` (taller Cerrado) oculta controles de escritura; el backend también lo rechaza con 409. No volver a mostrar el borrado de fichas en cerrado.
