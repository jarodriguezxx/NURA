# Tareas: fechas de actividades en Inicio y Actividades

Derivado de [requirements.md](requirements.md). Alcance confirmado con el usuario:
Inicio + Actividades; se excluye el módulo Agenda y Citas.

- [x] Confirmar el alcance con el usuario antes de tocar código.
- [x] Levantar `backend/schedule_service` en el puerto 8001 y documentar el comando.
- [x] Revisar esquema, rutas y componentes que ya manejan fechas de actividades.
- [x] Crear un sembrador idempotente que use la API real con la cuenta profesional demo:
  un curso, un taller, un evento y una conferencia, publicados, con fechas de inicio/cierre.
- [x] Ejecutar el sembrador en `auth_db` y comprobar el flujo completo: publicación,
  solicitud de `demo@nura.com` y aceptación de la inscripción en dos actividades.
- [x] Exponer las fechas de inicio/cierre de las actividades en los datos que consume Inicio.
- [x] Mostrar inicio/cierre en las tarjetas de Inicio y en Mis actividades, sin cambiar
  la regla de Disponibles ni el Historial.
- [x] Añadir al calendario de Inicio las fechas de actividades publicadas, con estilo
  distinto para las inscritas y texto accesible que nombre la actividad.
- [x] Actualizar pruebas de calendario/actividades y documentación breve (README y MEMORY).
- [x] Verificar lint, build, smoke_test.py, pruebas unitarias y navegador; registrar los
  fallos preexistentes que no correspondan a este cambio.

# Tareas (segunda entrega): calendarios unificados y apertura de fichas

Derivado del segundo bloque de [requirements.md](requirements.md). Alcance confirmado:
solo citas de la profesional cambian a lila; las fichas se marcan el día que pasan a
`Activa`; las sesiones demo se corrigen por API.

- [x] Extraer la rejilla y la leyenda de `CalendarioSeccion.jsx` a un componente
  compartido sin cambiar sus textos, clases de selección ni `aria-label`.
- [x] Usar esa rejilla/leyenda en `PatientAgenda.jsx` y en `ProfessionalAgenda.jsx`
  (Citas y Mi disponibilidad), conservando pestañas, selector de especialista y detalle.
- [x] Pasar las citas agendadas/confirmadas de la profesional a lila suave (`#D8B9EE`) y
  las por aceptar a lila oscuro (`#8E6BC2`) en Inicio, Citas y leyenda.
- [x] Ampliar el sembrador para convertir las actividades 14 y 15 en mixtas con
  `calendario` de sesiones reales, de forma idempotente, y verificar la API.
- [x] Crear la migración `031_fichas_activacion.sql` y su espejo en `docker-init`, con
  respaldo previo antes de aplicarla a `auth_db` local.
- [x] Registrar `activada_en` al transicionar una ficha a `Activa` (service/routes/
  esquemas), sin reescribirlo al editar o deshabilitar.
- [x] Exponer las fichas activas y visibles en `GET /api/v1/actividades/calendario` como
  una clave `fichas` con fecha, título, tipo e identificador único.
- [x] Mostrar esas fichas en el calendario del Inicio de la paciente con categoría
  propia, y actualizar `markerCounts`, texto accesible y leyenda.
- [x] Actualizar pruebas unitarias/de navegador y los smoke de talleres/actividades;
  documentar en README y memorias.
- [x] Verificar lint, build, smoke_test.py, pruebas y navegador sobre la base local.

# Tareas (tercera entrega): fichas entregadas fuera del calendario

Derivado del tercer bloque de [requirements.md](requirements.md). Alcance confirmado:
ocultar solo para la paciente que envió evidencia, reaparece al borrar el último
envío, y solo en `Actividad`/`Autoevaluación`.

- [x] Ampliar la consulta de `fichas` en `backend/app/modules/actividades/routes.py`
  para excluir, solo en rol paciente, las fichas `Actividad`/`Autoevaluación` con
  evidencia propia, sin afectar a la profesional ni a otras pacientes.
- [x] Añadir una prueba en `backend/taller_smoke_test.py` que verifique ocultar al
  enviar, reaparecer al borrar el último envío y que la profesional sigue viéndolas.
- [x] Verificar lint, build, pruebas de talleres/actividades y navegador; actualizar
  README y memorias sin añadir migración ni datos personales.

# Tareas (cuarta entrega): calendarios vigentes, navegables y sin psicología

Derivado del cuarto bloque de [requirements.md](requirements.md). Alcance confirmado:
ocultar psicología en calendarios, excluir activities cerradas también para la
profesional, hacer clicable todo el Inicio y rotular por tipo de programa.

- [x] Quitar leyenda, color y marcadores de psicología de todas las rejillas, filtrando
  las citas de esa especialidad al construir cada calendario sin borrarlas de la BD.
- [x] Excluir talleres `Cerrados` de `GET /api/v1/actividades/calendario`, de las
  fechas del Inicio y de las solicitudes de taller de la profesional; añadir
  `id_taller` a cada ficha.
- [x] Hacer clicables fichas, sesiones, fechas, citas y pendientes del Inicio, llevando
  a la ficha concreta, al curso, al detalle de la cita o al Diario según corresponda.
- [x] Cambiar los textos de Disponibles y Vigentes a «Abrir curso/taller/evento/
  conferencia» con respaldo «Más información».
- [x] Ampliar pruebas Node/backend y del navegador, y verificar lint, build,
  smoke_test.py, taller_smoke_test.py y actividades_smoke_test.py.
- [x] Actualizar README y memorias con las decisiones y sin datos sensibles.

# Tareas (quinta entrega): solo vigentes en «Mis actividades»

Derivado del quinto bloque de [requirements.md](requirements.md). Alcance confirmado:
ocultar de «Vigentes» las inscripciones cerradas y las que ya pasaron su fecha de fin,
sin tocar «Historial».

- [x] Añadir `actividadTerminada` con la fecha de hoy en la zona de la agenda y una
  fecha de fin válida, sin inventar vencimientos.
- [x] Filtrar «Vigentes» en `MisTalleres.jsx` y calcular el filtro de tipos sobre la
  lista resultante, dejando «Historial» sin cambios.
- [x] Cubrir la regla con pruebas Node y ampliar el navegador del Inicio con una
  actividad concluida por fecha y otra cerrada.
- [x] Verificar lint, build, pruebas Node y navegador; actualizar documentación.

# Tareas (sexta entrega): Inicio limpio y fechas obligatorias

Derivado del sexto bloque de [requirements.md](requirements.md). Alcance confirmado:
ocultar terminadas en «Tus actividades», separar el icono del tipo y validar fechas
al crear/o editar un curso, taller, evento o conferencia.

- [x] Aplicar `actividadTerminada` al listado del Inicio y a `activityDateEvents`,
  retirando la etiqueta «Terminada» que ya no tiene sentido.
- [x] Añadir `gap-2` al chip de tipo de las tarjetas del Inicio.
- [x] Crear `validacionPrograma.js` y usarlo en `TallerForm.jsx` antes de enviar:
  fecha de inicio siempre, cierre en Curso/Taller y sesiones mixtas completas.
- [x] Marcar los campos de fecha como `required` en el formulario.
- [x] Ampliar pruebas Node y del navegador, y verificar lint y build sin tocar la API.

# Tareas (séptima entrega): sesiones siempre visibles y calendario profesional completo

Derivado del séptimo bloque de [requirements.md](requirements.md). Alcance confirmado:
subformulario de sesiones en todo el formulario, enlace Meet de demostración y paridad
de clics del Inicio profesional con los del Inicio de la paciente.

- [x] Reescribir `validacionPrograma.js` para tomar las sesiones como fuente de fechas:
  al menos una fecha válida, sin duplicados, modalidad mixta con línea y presencial, y
  modalidad simple acorde a la actividad; actualizar sus pruebas Node.
- [x] Crear `meetDemo.js` con un enlace HTTPS de Meet aleatorio y editable; cubrirlo con
  pruebas Node sin llamadas de red.
- [x] Adaptar `TallerForm.jsx`: fieldset «Fechas y sesiones» siempre visible, sin campos
  duplicados, inicialización desde `calendario` o desde fechas anteriores, generación de
  enlace al elegir `En línea` y envío de `calendario` en todas las modalidades.
- [x] Permitir `calendario` en no mixtas en `_preparar_programa` de la API, validar
  fechas/modalidades y derivar inicio, fin y número de sesiones; añadir smoke de backend.
- [x] Añadir las fechas propias al Inicio profesional con `activityDateEventsPro`,
  leyenda «Fecha de actividad» y clics de sesión, fecha y cita hacia sus detalles.
- [x] Conectar `ProfessionalDashboard`, `GestionTalleres`, `TalleresAdmin` y
  `ProfessionalAgenda` con los identificadores abiertos desde el calendario.
- [x] Ampliar el navegador profesional para clics, detalle con enlace y subformulario;
  verificar lint, build, Node, navegador y los tres smoke tests.
- [x] Renombrar a «actividades» los textos de «cursos» del Inicio de la nutrióloga
  (tarjeta, nota de PostgreSQL y descripción del calendario), sin tocar los tipos.
- [x] Quitar el enlace duplicado de las tarjetas de pendientes del Inicio de la paciente:
  solo el título sigue abriendo su destino; el pie del calendario conserva «Ver en Agenda».
- [x] Actualizar README, requirements y memorias sin añadir secretos ni datos personales.

# Tareas (octava entrega): confirmación automática del pago

Derivado del octavo bloque de [requirements.md](requirements.md). Alcance confirmado:
confirmar al subir el comprobante, interruptor por actividad que nace apagado y
pendiente nuevo en el Inicio profesional; se conservan las correcciones posteriores.

- [x] Crear `032_actividades_pago_automatico.sql` y su espejo en `docker-init`, con
  `confirmacion_automatica boolean NOT NULL DEFAULT false`; registrarla en los
  preparadores de bases temporales y aplicarla a `auth_db` tras respaldo.
- [x] Añadir el campo al esquema Pydantic, a `CAMPOS_PROGRAMA`, a la duplicación y
  forzarlo a `false` cuando la actividad sea gratuita.
- [x] Confirmar automáticamente la inscripción al adjuntar el comprobante cuando el
  interruptor esté activo, conservando el comprobante en revisión.
- [x] Basar la revisión posterior en `comprobante_estado`: «Pedir otro comprobante»
  devuelve la inscripción a pendiente; regenerar el dossier fuera de la transacción.
- [x] Exponer los comprobantes pendientes en el detalle y el conteo en el listado de
  actividades de la profesional; añadir el pendiente del Inicio con su action.
- [x] Añadir la casilla al formulario, el aviso a la paciente y los textos del detalle.
- [x] Ampliar smoke de actividades, pruebas Node y del navegador; verificar lint, build
  y los tres smoke tests de backend.
- [x] Actualizar README y memorias sin guardar secretos ni datos personales.

# Tareas (novena entrega): aviso de acceso a actividades en el Inicio

Derivado del noveno bloque de [requirements.md](requirements.md). Alcance confirmado:
aviso para la profesional en su Inicio cuando una paciente pide ingresar a una
actividad, reutilizando el contador existente y sin correos ni tablas nuevas.

- [x] Extraer el conteo de solicitudes pendientes en `inicioModelPro.js` para
  compartirlo entre el aviso y el pendiente del calendario.
- [x] Mostrar el aviso «N paciente(s) quiere(n) ingresar a una actividad» dentro
  de «TUS ACTIVIDADES», con botón «Revisar solicitudes» hacia Actividades.
- [x] Refrescar `fetchWorkshops` al entrar a Inicio, al enfocar/visibilizar la
  pestaña y cada 30 segundos, con limpieza de listeners al salir.
- [x] Ampliar las pruebas Node y de navegador del Inicio profesional; verificar
  lint y build.
- [x] Actualizar README y memorias; mantener el cambio sin commit.

# Tareas (décima entrega): aviso de aprobación y pago para la paciente

Derivado del décimo bloque de [requirements.md](requirements.md). Supuesto aplicado:
aviso interno en el Inicio de la paciente cuando su solicitud de pago fue
aprobada, con fechas y subida habilitada según el servidor; pendiente de revisar
si se espera otro canal.

- [x] Respaldar `auth_db`, aplicar la migración 030 que crea
  `cuenta_transferencia_especialista` y verificar «Aprobar y reservar» sin
  cambiar código.
- [x] Añadir `activityPaymentAlerts()` en `inicioModel.js` para derivar los avisos
  de las inscripciones aprobadas que aún esperan pago.
- [x] Mostrar en `ActividadesInicio.jsx` el aviso con rango de pago, plazo exacto
  de `/pago` y botón «Subir comprobante» deshabilitado hasta `pago_abierto`.
- [x] Refrescar `useActividadesInicio` y el estado de pago al enfocar/visibilizar
  Inicio y cada 30 segundos, sin borrar el estado anterior si falla un refresco.
- [x] Llevar el botón a Actividades → Disponibles con la actividad seleccionada,
  reutilizando `PagoActividad` sin duplicar el formulario.
- [x] Ampliar pruebas Node y de navegador del Inicio paciente; verificar lint,
  build y smokes de backend.
- [x] Actualizar README y memorias; mantener el cambio sin commit.

# Tareas (undécima entrega): resumen acotado en el Inicio de la paciente

Derivado del undécimo bloque de [requirements.md](requirements.md). Solo se acota
el avance del Inicio; las inscripciones completas siguen en «Actividades vigentes».

- [x] Añadir `LIMITE_RESUMEN_INICIO = 4` y `resumenInicioPaciente()` en
  `inicioModel.js`: los avisos de pago ocupan cupo primero y las inscripciones
  vigentes completan hasta cuatro.
- [x] Mostrar ese cupo compartido en `ActividadesInicio.jsx` y conservar solo
  «Ver mis actividades»; retirar el enlace inferior duplicado.
- [x] Confirmar que `MisTalleres.jsx → Vigentes` no aplica corte y muestra todas
  las inscripciones.
- [x] Ampliar pruebas Node y de navegador del Inicio paciente; verificar lint y
  build.
- [x] Actualizar README y memoria; mantener el cambio sin commit.


## Pacientes por nutrióloga (7 dic 2026)
- Modo optativo PACIENTES_POR_NUTRIOLOGA=1, apagado por defecto. Asignación inicial por administrador, una responsable por paciente, sin transferencias automáticas.
- Filtrar en servidor pacientes, expediente, diario, notas, IA y asistente. Agenda: solicitudes nuevas solo a la profesional asignada.
- Migración 034 solo en bases locales aisladas; probar dos nutriólogas activas, sin asignación, acceso cruzado, roles incorrectos y modo legado. Publicación autorizada posteriormente: respaldo y migración 034 en Neon; 13 pacientes existentes con Ivonne y Verónica sin pacientes, según confirmación del propietario. No copiar cuentas de demo a producción.


## Modalidad elegida por la paciente (7 dic 2026)
- Sustituye la decisión anterior: paciente debe elegir presencial/en línea entre opciones disponibles y API exige ese valor. Nutrióloga ve la elección preseleccionada y puede ajustarla al aceptar; se conserva pago, permisos, consultorio y Meet. Solicitudes legadas por_definir requieren elección profesional. Sin migración ni cambios a citas existentes. Probar ambos sentidos, rechazo de omisión y pantallas móvil/escritorio antes de publicar.
