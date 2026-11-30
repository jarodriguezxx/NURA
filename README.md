# NURA

Demo local de acompañamiento nutricional y psicológico con React + JavaScript, Vite y CSS/Tailwind en frontend; Python + FastAPI, Uvicorn y PyJWT en backend. Conserva el diseño del acceso y el dashboard original.

Requisitos: Python 3.10+ y Node.js 22.22+ con npm. No requiere pnpm. El registro y acceso reales requieren PostgreSQL; AUTH_MODE=demo permite ejecutar solo las cuentas de ejemplo.

## Primera ejecución en Windows (PowerShell)

Terminal 1, desde la raíz del repositorio:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --env-file .env --host 127.0.0.1 --port 8000
```

Si Python está disponible con el lanzador py, usar py -m venv .venv. No hace falta activar el entorno.

Terminal 2, también desde la raíz:

```powershell
cd frontend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run dev
```

Abrir http://localhost:5173 y crear una cuenta. Solo con AUTH_MODE=demo se habilitan las cuentas de ejemplo (demo@nura.com / demo123). Mantener las dos terminales abiertas. CORS permite exactamente localhost:5173; Vite no cambia silenciosamente de puerto. API: http://localhost:8000/health. Swagger: http://localhost:8000/docs.

## Siguientes ejecuciones

Backend: desde backend, .\.venv\Scripts\python.exe -m uvicorn main:app --reload --env-file .env --host 127.0.0.1 --port 8000.
Frontend: desde frontend, npm.cmd run dev. También npm.cmd run dev desde la raíz inicia solo el frontend.

macOS/Linux: crear el entorno con python3 -m venv .venv y usar .venv/bin/python; sustituir Copy-Item por cp y npm.cmd por npm.

## Carpetas

- frontend/src/modules/autenticacion/pages/LoginPage.jsx: acceso visual conectado a FastAPI.
- frontend/src/modules/paciente/pages/Dashboard.jsx: Inicio, Mi perfil, Agenda, Diario, Comunidad y Actividades (pestañas Disponibles y Mis actividades).
- frontend/src/modules/profesional/talleres y frontend/src/modules/paciente/talleres: listado de Actividades por tipo, administración con fichas, recursos de apoyo y envío de evidencias.
- frontend/src/components/SelectorArchivo.jsx: dropzone compartido (clic o arrastrar) para evidencias y recursos; frontend/src/components/Ficha.jsx (las nueve fichas de un curso, cada tipo con su propia identidad visual —tamaños, colores y tipografía distintos— y párrafos largos ampliables con "Leer más"), VistaPreviaCurso.jsx (vista previa antes de unirse), ChatFicha.jsx (mini chat por ficha Chat) y SeccionEnPreparacion.jsx (pestañas en preparación).
- frontend/src/modules/nutriologo y psicologo: módulos reservados.
- frontend/src/services/api.js: peticiones HTTP compartidas; frontend/src/services/talleres.js agrega el envío multipart de evidencias y recursos.
- frontend/src/components/RecursosApoyo.jsx: render compartido de recursos (video embebido o enlace).
- backend/app/main.py: montaje de FastAPI y CORS.
- backend/app/modules/autenticacion: rutas, validación y JWT.
- backend/app/modules/talleres: cursos (antes "talleres"), fichas con nueve tipos, recursos de apoyo, solicitudes de ingreso, mini chat y evidencias en Google Drive.
- backend/app/modules/paciente, nutriologo y psicologo: módulos reservados.
- backend/main.py: entrada compatible con uvicorn main:app.

## Alcance

POST /registro guarda pacientes en PostgreSQL con contraseñas Argon2id. POST /login valida sus credenciales y entrega un JWT de acceso en memoria válido hasta cinco minutos; una cookie HttpOnly opaca permite restaurar la sesión tras recargar. El servidor renueva la inactividad únicamente ante actividad del usuario y logout revoca la sesión. Las cuentas profesionales deben existir previamente en la base; el registro público no asigna esos roles. Citas, metas y datos clínicos de los paneles siguen siendo ejemplos.

El módulo de Talleres sí está conectado a PostgreSQL: `GET/POST /api/v1/workshops`, `GET /api/v1/workshops/{id}`, `GET /api/v1/workshops/{id}/preview` (vista previa sin inscribirse), `PATCH` de taller y actividad (fichas), `POST /api/v1/workshops/{id}/activities`, `DELETE /api/v1/activities/{id}` (solo sin evidencias), solicitudes de ingreso en `POST /api/v1/workshops/{id}/requests` y su resolución en `PATCH /api/v1/workshops/{id}/requests/{id_paciente}` (aceptar con cupo o rechazar), listado de pacientes en `GET /api/v1/patients`, recursos de apoyo en `POST /api/v1/activities/{id}/resources` (multipart), `POST /api/v1/activities/{id}/resources/link`, `PATCH/DELETE /api/v1/activities/{id}/resources/{recurso_id}` y su vista previa en `GET /api/v1/activities/{id}/resources/{recurso_id}/archivo`, envío de evidencias en `POST /api/v1/activities/{id}/submit` (multipart), su revisión en `GET /api/v1/activities/{id}/submissions`, `PATCH/DELETE /api/v1/activities/{id}/evidencias/{evidencia_id}` con vista previa en `GET /api/v1/activities/{id}/evidencias/{evidencia_id}/archivo` (solo la dueña edita su comentario o borra su evidencia; los `GET .../archivo` sirven los bytes validando el JWT en el encabezado, que es como se previsualizan las imágenes en línea), y el mini chat de las fichas Chat en `GET/POST /api/v1/activities/{id}/comments` más `PATCH/DELETE /api/v1/activities/{id}/comments/{comentario_id}` (leen el especialista y los participantes aceptados; escribe solo el paciente aceptado, edita el autor, borra el autor o el especialista). Solo las especialistas administran; la paciente ve el catálogo de cursos publicados (o en los que ya está inscrita) y, dentro de ellos, las fichas en estado `Activa`, y nunca ve la palabra "Publicado".

El JWT de acceso solo vive en memoria; no se guarda en `localStorage` ni `sessionStorage`. La cookie HttpOnly restaura la sesión tras recargar y vence con cinco minutos de inactividad real; el modo demo conserva sus sesiones solo mientras vive el proceso. Recordar mi correo guarda únicamente el correo. `JWT_SECRET` es opcional: vacío genera una clave efímera; definir una clave privada estable en backend/.env para evitar que un reinicio invalide tokens. Las credenciales públicas son exclusivamente para demo local; no desplegar como autenticación de producción.

La migración retira de la ejecución Agent-Native, Nitro, TypeScript y Drizzle. El código previo se conserva en legacy/agent-native/ para referencia; no se instala ni compila. El historial de Git también conserva la versión anterior. No se migran ni borran archivos locales de datos del antiguo framework.

## Ejecución del perfil: cuentas conectadas y notificaciones

En **Mi perfil** hay dos secciones nuevas de diseño: **Cuentas conectadas**, con tarjetas para Google y correo/calendario marcadas "Próximamente" (OAuth RF-02), y **Notificaciones y preferencias**, con toggles de recordatorios (diario, citas, talleres, comunidad) y frecuencia. Las preferencias son de ejemplo: no se envían notificaciones ni se conecta ninguna autorización real.

## Perfil editable, foto, contraseña y eliminación de cuenta

GET /perfil ahora entrega también ocupacion, descripcion, tiene_avatar, creada_con_google, vinculada, pseudonimo, usar_pseudonimo, metas y telefono. POST /perfil/actualizar guarda nombre, ocupación (80), descripción (500), pseudónimo (32), metas (hasta cinco de 120 caracteres) y teléfono celular (opcional; acepta 10 dígitos con o sin separadores y descarta el prefijo +52, se guarda normalizado a dígitos y se muestra como xxx-xxx-xxxx), sin cambiar correo ni rol; los campos no enviados conservan su valor y enviarlos vacíos los borra. POST /perfil/contrasena exige la contraseña actual; POST /perfil/avatar admite PNG, JPG o WebP hasta 6 MB y GET /perfil/avatar entrega los bytes; POST /perfil/avatar/eliminar la quita. POST /perfil/eliminar borra la cuenta con doble confirmación: contraseña actual para cuentas con contraseña y ventana de Google con desafío de un solo uso para las creadas con Google. La migración backend/migrations/002_google_signin.sql y backend/migrations/003_perfil_usuario.sql (o docker-init/07-perfil.sql en volúmenes nuevos) crean usuario_avatar, ocupacion, descripcion, creada_con_google, pseudonimo, usar_pseudonimo, metas y telefono. El pseudónimo y las metas ahora persisten en PostgreSQL y alimentan la comunidad con el alias referido. Verificación: backend/perfil_smoke_test.py sobre una base temporal nura_auth_test_*.

## Comprobaciones

Desde la raíz: npm.cmd run build y npm.cmd run lint.
Desde backend: .\.venv\Scripts\python.exe smoke_test.py.
La prueba HTTP arranca su propia API en un puerto libre y valida health, credenciales incorrectas/correctas, perfil protegido, JWT ausente/inválido/expirado/falsificado y CORS.

Para el módulo de talleres, sobre una base temporal (nunca `auth_db`):

```powershell
cd backend
.\.venv\Scripts\python.exe preparar_base_test.py nura_auth_test_talleres
$env:DB_NAME = "nura_auth_test_talleres"
.\.venv\Scripts\python.exe taller_smoke_test.py
```

`taller_smoke_test.py` (36 pruebas) comprueba 401 sin JWT, 403 para la paciente administradora, el flujo de solicitudes (solo cursos publicados, idempotencia con solicitud pendiente, re-solicitud tras rechazo, capacidad al aceptar, baja de inscripción), estados de ficha (ocultas para pacientes en borrador/deshabilitadas y bloqueo de envío), las nueve fichas con `vista_previa` por defecto y vista previa del curso (solo fichas activas marcadas, sin participantes ni evidencias, 404 en borrador), evidencias limitadas a Actividad/Autoevaluación, CRUD de recursos de apoyo con validación de enlaces, borrado de ficha (409 cuando ya hay evidencias, sin huérfanos en Drive: la carpeta borrada se lleva su contenido; el chat se borra en cascada), vista previa por proxy (dueña/especialista/401/404), edición de comentario y borrado de evidencia solo por su dueña, edición y renombre de recursos (el nombre sigue a Drive), palabras clave del curso (hasta 10, deduplicadas sin distinguir mayúsculas, visibles en catálogo y vista previa, 422 al exceder el límite), reorden de fichas (`PUT /workshops/{id}/activities/order` con la lista completa: 200, 409 si no coincide, 422 si repite ids, 404 si el curso no existe, y el orden respetado en detalle y vista previa), que el historial solo muestre los talleres inscritos, el mini chat (solo fichas Chat, solo participantes aceptados, autor edita/borra, especialista modera, curso cerrado en solo lectura), archivos rechazados (422/413), el envío feliz con enlace de Drive, la lista de evidencias y que un fallo de Drive o de la base no deje archivos ni filas huérfanas. Google Drive está simulado en memoria.

## Demo D3

Mostrar /health; intentar contraseña incorrecta; entrar con el usuario demo; recorrer Inicio y Mi perfil; mostrar /perfil protegido en Swagger; cerrar sesión. La agenda no tiene citas ficticias como respaldo: para operarla se necesitan cuentas persistentes, vínculos y el servicio independiente. Los demás módulos clínicos siguen fuera del alcance de la agenda.

## Portada pública

/ muestra la portada NURA. /iniciar-sesion abre el formulario existente y /mi-espacio muestra el dashboard tras validar credenciales en FastAPI. /registro muestra el diseño de Crear cuenta: nombre, correo, contraseña y confirmación. Valida campos solo en el navegador y muestra un aviso de vista previa; no envía datos, no guarda información y no crea usuarios. La portada vive en frontend/src/modules/inicio/. La recarga restaura la sesión mediante cookie HttpOnly, sin persistir el JWT en el navegador.

## Agenda del paciente (etapa 2A)

Con una cuenta persistente de paciente vinculada, **Mis citas** consulta el catálogo de especialistas activas, bloques reales y hasta 100 citas recientes (también pasadas). Se puede reservar un bloque disponible, ver el estado y obtener un enlace de Meet únicamente cuando una cita virtual propia esté confirmada y vigente. La fecha, duración, modalidad y zona corresponden a la API; no se prohíben fines de semana por defecto.

Para arrancar esta función, mantener PostgreSQL migrado, la API principal y `backend/schedule_service` activos. Compartir `JWT_SECRET` estable en ambas APIs y configurar `VITE_AGENDA_URL` (por defecto `http://localhost:8001`) y `FRONTEND_ORIGIN` (por defecto `http://localhost:5173`). La API controla las reservas concurrentes; el worker separado prepara enlaces de Meet, procesa retiros y vencimientos. La API permite cancelar y reagendar citas individuales, además de cambios de franja que afectan varias citas y requieren consenso; la franja queda bloqueada mientras esperan respuesta. Para retiros virtuales inciertos, el estado permanece pendiente de verificación. La interfaz debe adaptarse. Las notificaciones están aplazadas. `AUTH_MODE=demo` no crea identidades persistentes de agenda. Consultar [operación y pruebas del servicio](backend/schedule_service/README.md).

**Backend de etapa 2B implementado e integrado:** las nuevas solicitudes quedan pendientes hasta su aceptación o rechazo con contrapropuesta por la especialista y vencen tras dos horas; el paciente elige modalidad y la presencial requiere consultorio configurado. La reagenda individual requiere aceptación de la otra parte; la virtual conserva el Meet anterior hasta que el nuevo esté listo. Los cambios multi-cita se aplican solo con el consenso acordado. Requiere migraciones 011–018 y `worker_solicitudes.py`; la interfaz se verificó en navegador con datos sintéticos sobre PostgreSQL aislado. Las estructuras 011–018 se verificaron en el volumen local; no se reaplicaron en esta tarea. El cierre de retiros inciertos sigue pendiente de política; las notificaciones están aplazadas.

### Pagos manuales de citas — nueva integración, migración pendiente

La especialista configura una tarifa única en **Agenda profesional → Definir disponibilidad**; se aplica a todas sus citas nuevas, presenciales y virtuales. `0` representa consulta gratuita y una tarifa sin configurar bloquea nuevas reservas. La solicitud guarda el importe vigente; cambiar la tarifa no altera citas ya creadas. Una cita pagada pasa a `pendiente_pago` tras la aceptación profesional y retiene el horario durante 48 horas. El paciente ve instrucciones de transferencia y referencia `NURA-CITA-{id_cita}`, y carga PNG/JPG/PDF de hasta 10 MB. El archivo es privado en PostgreSQL; la especialista propietaria puede descargarlo y confirmar el pago o pedir otro comprobante con motivo. La confirmación presencial confirma la cita; la virtual inicia Meet. Las reagendas aceptadas conservan un solo pago, sin cobro duplicado ni reembolso automático.

La migración es `backend/migrations/019_schedule_pagos.sql`; `docker-init/22-schedule_pagos.sql` es su equivalente de instalación nueva. `worker_solicitudes.py` procesa también pagos vencidos. La migración 019 ya se aplicó a `schedule_db` local; en otros entornos se requiere respaldo, revisión del destino y autorización antes de migrar. Contrato y verificación: [backend/schedule_service/README.md](backend/schedule_service/README.md) y [REQUIREMENTS.md](backend/schedule_service/REQUIREMENTS.md).

Los datos receptores de transferencias se administran en **Perfil → Datos para recibir transferencias** y son comunes a citas y actividades. Las migraciones nuevas `030_datos_bancarios_transferencia.sql` (auth_db, incluye Actividades) y `025_schedule_datos_bancarios.sql` (schedule_db) guardan la cuenta y copias por reserva; `docker-init/33-datos-bancarios-transferencia.sql` es para volúmenes nuevos. En cada base existente, respaldar y revisar destino antes de aplicar explícitamente su migración; el arranque no migra bases. Los pagos ya reservados conservan la cuenta guardada; sus pantallas advierten si hubo cambios o si el pago anterior carece de una copia verificable. No configurar las variables antiguas de transferencia como sustituto del Perfil.

## Comunidad y Foro persistente

**Ajuste 24 nov:** Moderación se simplifica a **Pendientes por aprobar / Otros** y
**Aprobar / Quitar**. La nutrióloga administra etiquetas (agregar, renombrar, eliminar)
y el Foro filtra con un selector de etiquetas. Se preservan contenido y auditoría.
Requiere `024_foro_etiquetas.sql`, **aplicada localmente el 24 nov con autorización,
respaldo y restauración aislada verificados**. Otras instalaciones deben migrar explícitamente.
Detalle de API, compatibilidad y pruebas en [docs/FORO.md](docs/FORO.md).
Para quien publique en producción: [guía de entrega y migraciones](docs/comunidad/publicacion-develop-20261124/ENTREGA.md).

En **Comunidad → Foro** se guardan publicaciones, comentarios, apoyos y reportes en PostgreSQL. Pacientes y especialistas activas autenticadas comparten un foro común; cada persona puede editar únicamente sus publicaciones y reportar contenido. Se respeta el pseudónimo elegido en el perfil. No es público ni se publica en Facebook, pero tampoco es una conversación individual ni una cohorte limitada. Solo la **nutrióloga activa** revisa el contenido, con auditoría persistente: **Aprobar** no requiere comentario y **Quitar** exige motivo privado para el autor. Los estados y eventos históricos se conservan. **Testimonios se retiró**; las reseñas de portada/Admin se conservan. Instrucciones y contrato en [docs/FORO.md](docs/FORO.md). En otras instalaciones, tras respaldo, revisión del destino y autorización, aplicar desde `backend` `.venv/Scripts/python.exe migrate_moderacion.py`. Publicar Git no migra Neon ni otras bases.

El encabezado del Foro es compacto. Los menús de cuenta y notificaciones tienen fondos opacos en claro/oscuro. El panel recuerda el tema del navegador y lo aplica desde la entrada, sin cambiar al abrir un menú; inicio público, acceso y registro permanecen claros. La preferencia no se asocia a cuentas ni cambia la autenticación.

**Comunidad** abre **Facebook**, seguido de **Foro**. Facebook muestra hasta nueve tarjetas por página (tres columnas en escritorio), sin banner superior y con flechas Anterior/Siguiente. Admin y nutrióloga activa conservan hasta tres fijadas globales primero; se guardan en PostgreSQL y no modifican Facebook. El Foro añade revisión previa de publicaciones, comentarios y ediciones por la nutrióloga, etiqueta opcional y avisos internos: pendientes privados, rechazos genéricos a terceros y motivo solo al autor. **Migración 022 aplicada localmente el 18 nov**, con autorización y respaldo restaurado/verificado; conserva el contenido y los estados anteriores. Otras instalaciones deben respaldar y migrar explícitamente. Operación y permisos en [docs/FORO.md](docs/FORO.md). Configuración privada, token y pruebas en [docs/FACEBOOK.md](docs/FACEBOOK.md); guía de reunión en [docs/GUIA_FACEBOOK_CLIENTA.md](docs/GUIA_FACEBOOK_CLIENTA.md). Requisitos, tareas y memoria en [docs/comunidad](docs/comunidad).

## Actividades: cursos, talleres y eventos (conectado a PostgreSQL y Google Drive)

La paciente explora y solicita acceso en **Actividades → Disponibles** y consulta en **Actividades → Mis actividades** los cursos, talleres, eventos y conferencias con inscripción confirmada; la pestaña activa se conserva en `?vista=`. Puede buscar, filtrar por tipo y consultar las actividades cerradas en **Historial**. Las fichas activas pueden incluir materiales, entrega de evidencias o chat según su tipo. Las actividades cerradas quedan disponibles como referencia.

El **Inicio** muestra en «Tus actividades» el rango de fechas de las inscripciones y el calendario marca el inicio y el cierre de las actividades publicadas (ámbar) aparte de las sesiones (azul); son referencias de agenda, no citas ni asistencia. Para sembrar en local un curso, un taller, un evento y una conferencia reales con fechas e inscripción aceptada de `demo@nura.com`, con la API en 8000 ejecutar desde `backend`: `.venv/Scripts/python.exe sembrar_actividades_demo.py` (idempotente, usa la API y no inserciones directas). El sembrador ajusta también el curso y el taller a modalidad mixta con un `calendario` de sesiones reales y crea tres fichas demo (`Actividad`, `Autoevaluación` y `Chat`) abiertas el día de alta. El servicio de agenda se levanta desde `backend/schedule_service` con `..\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001`.

Los calendarios del Inicio, **Citas** y **Mi disponibilidad** comparten la misma rejilla y leyenda: celdas redondeadas, número en círculo, barras por día y detalle al lado. En los calendarios de la profesional, la cita agendada/confirmada se pinta lila suave (`#D8B9EE`) y la que está por aceptar lila oscuro (`#8E6BC2`); el verde de Nutrición en el Inicio de la paciente no cambia. Las fichas de tipo `Actividad`, `Autoevaluación` y `Chat` (foro del curso) registran su día de apertura en `taller_actividad.activada_en` y se muestran en el calendario del Inicio solo ese día, con título y tipo; al deshabilitarlas dejan de verse sin perder la fecha histórica. Si la paciente ya envió su evidencia en una ficha `Actividad` o `Autoevaluación`, esa ficha se omite solo de **su** calendario y vuelve a aparecer al borrar todos sus envíos; la profesional y las demás participantes la siguen viendo, y en «Mis actividades» la ficha no se oculta. `GET /api/v1/actividades/calendario` devuelve `{sesiones, fichas}` por separado. La columna `activada_en` se agrega con `backend/migrations/031_fichas_activacion.sql` (equivalente `docker-init/34-fichas-activacion.sql`) de forma explícita y previo respaldo; no se aplica automáticamente en otras instalaciones.

Las cuatro rejillas (Inicio y Citas de la paciente; Inicio y Agenda de la profesional) omiten las citas de psicología al construir el calendario, sin borrarlas de la base ni tocar el historial clínico; el púrpura queda reservado a las fichas abiertas de la paciente y el lila sigue identificando las citas de la profesional. Las actividades `Cerradas` no generan sesiones, fichas ni solicitudes en el calendario, y las fechas de inicio/cierre del Inicio solo se marcan para inscripciones vigentes. En el Inicio, fichas, sesiones, fechas, citas y pendientes son clicables: abren la ficha concreta en «Mis actividades», el detalle del curso, el detalle de la cita en Agenda o el Diario. En las tarjetas de pendientes solo el título es clicable (se retiró el botón inferior que repetía la misma acción); el pie del calendario conserva «Ver en Agenda». Los botones de Disponibles y Vigentes dicen «Abrir curso/taller/evento/conferencia» según `tipo_programa`, con «Más información» como respaldo. En «Actividades → Mis actividades → Vigentes» solo se muestran las inscripciones en curso: se ocultan las `Cerradas` y las que ya pasaron su `fecha_fin` (en la zona `America/Mazatlan`); «Historial» sigue igual. El panel «Tus actividades» del Inicio aplica la misma regla y separa el icono del tipo con un espacio real. El Inicio de la profesional tiene las mismas acciones: sus sesiones, fechas de actividad y citas abren el detalle de la actividad o de la cita, con leyenda propia para las fechas de actividad (incluso en borrador, nunca cerradas o terminadas). La tarjeta de administración, la nota de PostgreSQL y la descripción del calendario dicen «actividades» en lugar de «cursos»; los tipos Curso/Taller/Evento/Conferencia conservan su nombre. Al crear o editar un curso, taller, evento o conferencia, el subformulario «Fechas y sesiones» está siempre visible: cada sesión lleva fecha, modalidad, hora y acceso, y las sesiones en línea reciben un enlace de demostración de Meet generado automáticamente y editable (no crea reuniones reales). Las sesiones son la fuente de inicio, cierre y número de sesiones en cualquier modalidad; la validación en `validacionPrograma.js` exige al menos una fecha válida, sin duplicados, con ambas modalidades en las actividades mixtas y acordes con la modalidad en las simples, aunque sea borrador o gratuita.

La especialista administra **Cursos**, **Talleres**, **Eventos** y **Conferencias** desde un listado de **Actividades**, con filtros por tipo y estado. El formulario adapta los campos al tipo elegido y siempre ofrece el subformulario de sesiones. Cada fecha tiene su modalidad, hora y acceso (sede o enlace), también en actividades no mixtas; el grupo comparte un solo cupo y una sola inscripción. El formulario muestra una vista previa y permite fijar el precio por persona en MXN; el enlace de Meet es solo una URL de demostración editable. El catálogo muestra el costo y el horario; el enlace se entrega en el detalle a las pacientes con inscripción aceptada. Se conserva la gestión de solicitudes, fichas, vista previa, recursos, chat y evidencias en Drive. Las fichas nacen en `Borrador` (solo las ve la especialista), se publican como `Activa` y pueden quedar `Deshabilitada`; una ficha con evidencias no se puede eliminar (409): se deshabilita para ocultarla sin perder envíos. El nombre "taller" solo cambió en la interfaz: las tablas y endpoints siguen llamándose `taller` / `/workshops`.

Las tablas `taller`, `taller_actividad`, `taller_inscripcion` y `taller_evidencia` se crean con `backend/migrations/005_talleres.sql` (o `docker-init/08-talleres.sql` en volúmenes nuevos); `006_talleres_recursos.sql` agrega el estado de actividad y la tabla `taller_recurso`, `007_talleres_ediciones.sql` agrega `tema` y `edicion` (columnas retiradas por la 015), `011_talleres_solicitudes.sql` agrega el estado de solicitud a `taller_inscripcion`, `012_talleres_fichas.sql` amplía el tipo de ficha a nueve valores y agrega `vista_previa`, `013_talleres_comentarios.sql` crea el mini chat `taller_comentario`, `014_talleres_orden.sql` agrega `taller_actividad.orden` y lo rellena por fecha de creación (las fichas existentes conservan su lugar), y `015_talleres_palabras_clave.sql` agrega `taller.palabras_clave`, convierte el `tema` existente en su primera palabra clave y elimina `tema`/`edicion` (o `docker-init/14`, `15`, `16`, `17` y `18` en volúmenes nuevos). `backend/ejemplos_cursos.sql` crea tres cursos de ejemplo publicados (idempotente, se aplica igual que una migración) con palabras clave, fichas de los nueve tipos y videos de YouTube de apoyo. El orden de las fichas se guarda con `PUT /api/v1/workshops/{id}/activities/order`, que recibe la lista completa de ids. Los archivos viven en Google Drive dentro de `NURA/<taller>/<actividad>/` (OAuth de la cuenta que autoriza con `backend/autorizar_drive.py`; `DRIVE_MODE=auto|real|mock` —default `auto`— decide entre Google real o enlaces simulados para que la demo nunca truene); en la base solo queda el enlace. Ver [docs/GOOGLE_DRIVE.md](docs/GOOGLE_DRIVE.md). Verificación: `backend/taller_smoke_test.py` sobre una base temporal `nura_auth_test_*`, con Drive simulado.

## Perfil del paciente (prototipo local)

En **Mi perfil**, el paciente puede editar su nombre de presentación, hasta cinco metas de bienestar y una preferencia de pseudónimo. Guardar actualiza la vista, el saludo y el avatar de la sesión; Cancelar descarta el borrador. Correo y rol conservan los datos autenticados y no se pueden editar.

Los cambios solo viven en memoria y se reinician al cerrar sesión o recargar. La preferencia de privacidad es una vista previa: no modifica publicaciones ni permisos reales. La persistencia del perfil y la aplicación de permisos quedan pendientes del backend.

## Diario del paciente (prototipo local)

En **Mi diario** el paciente registra alimentación y emociones en tres pasos, con validaciones y registros guardados en PostgreSQL. **Mi historial** consulta los registros propios por fecha y permite ver detalle, editar y eliminar con confirmación. La información permanece al volver a iniciar sesión. La nutrióloga activa puede consultar el diario completo en el expediente de la paciente. Ver la sección Diario con persistencia para las migraciones necesarias.

## Panel profesional (agenda conectada; otras vistas de ejemplo)

La agenda profesional exige una cuenta de especialista persistente y activa; las otras subvistas conservan sus prototipos locales:

- **Agenda y Citas (30–31):** consulta de citas propias con nombre del paciente, registro de franjas concretas o repetidas y configuración de modalidad/consultorio. La especialista puede cambiar o eliminar franjas libres; la API bloquea el borrado si hay citas activas o un cambio en curso. Arriba tiene una bandeja desplazable para solicitudes y pagos por revisar, con acciones «Administrar»; las tareas atendidas desaparecen. Se ocultan solicitudes vencidas y canceladas/rechazadas sin borrar el historial del paciente.
- **Pacientes:** lista de cuentas reales con búsqueda y orden por citas de PostgreSQL. Cada paciente tiene un expediente único, con Información, Citas y notas, y Diario compartido.
- **Resumen con IA (29):** generación de un clic, edición del borrador y aprobación previa antes de guardarlo (RF-14, ISO/IEC 42001 en diseño).
- **Actividades (32–37):** listado en tarjetas con pestañas por tipo y filtro por estado. Permite publicar actividades, revisar solicitudes y comprobantes, administrar fichas y recursos, y revisar evidencias.
- **Comunidad:** Facebook y Foro persistentes; solo nutrióloga activa revisa pendientes/reportados con Aprobar/Quitar y administra etiquetas. Testimonios retirado.

Fuera de la agenda, las vistas de ejemplo viven en la sesión activa y se restablecen al cerrar sesión o recargar. La autorización clínica y la IA no quedan implementadas por esta integración.

## Logo

El logo original está en imagenes/Logo.png. Su copia pública está en frontend/public/brand/nura-logo.png. BrandLogo.jsx lo comparte entre portada, acceso, aviso de registro y dashboard; también se usa como icono de pestaña. La imagen original se conserva sin modificaciones.

## Docker
Configurar las credenciales privadas como variables de entorno; no escribirlas en docker-compose.yaml. Seguir las instrucciones de PostgreSQL y autenticación persistente que aparecen abajo. El backend activo se ejecuta desde backend/main.py, no desde los servicios vacíos.
## PostgreSQL local con Docker

La base local usa `127.0.0.1:5433` para evitar conflictos con PostgreSQL instalado en Windows. Docker Desktop debe estar iniciado. En PowerShell, desde la raiz del proyecto:

```powershell
$env:POSTGRES_USER = "admin"
$env:POSTGRES_PASSWORD = Read-Host "Contrasena de PostgreSQL"
docker compose up -d postgres
docker compose ps
```

Los scripts UTF-8 de `docker-init/` crean las cinco bases y sus tablas solo cuando el volumen esta vacio. El propietario de las tablas de estos scripts es `admin`. No borrar el volumen para actualizar una base existente. Cambiar las variables de entorno no cambia la contrasena de una base ya inicializada.

Los archivos `.env` de cada servicio deben usar `DB_HOST=127.0.0.1`, `DB_PORT=5433`, `DB_USER=admin`, la contrasena local y el nombre de su base. No subir `.env` ni credenciales a Git. Los servicios separados son una estructura inicial; el backend activo ya persiste registro y login como se describe abajo. Cada computadora mantiene su propio volumen y sus propios datos.

## Registro e inicio de sesion con PostgreSQL

El backend activo (`backend/main.py`) usa PostgreSQL por defecto (`AUTH_MODE=postgres`). Configurar `backend/.env` desde `backend/.env.example`, con las credenciales privadas de la base ya creada. Instalar de nuevo `backend/requirements.txt` y reiniciar Uvicorn con `--env-file .env`. Las carpetas `*_service` siguen siendo estructuras iniciales; el acceso persistente esta integrado en `backend/app/modules/autenticacion`.

`POST /registro` crea una cuenta de paciente en `auth_db.public.usuario`; valida nombre, correo y contrasena de 12 a 128 caracteres. Guarda un hash Argon2id, nunca la contrasena original. No admite elegir roles profesionales desde el formulario publico. `POST /login` consulta PostgreSQL y emite un JWT de cinco minutos; `POST /session/restore` y `POST /session/activity` validan la cookie HttpOnly opaca y mantienen una expiración deslizante de cinco minutos. `POST /logout` revoca la sesión. La migración aditiva `backend/migrations/029_auth_session.sql` (equivalente `docker-init/32-auth-session.sql`) debe aplicarse explícitamente a cada base de autenticación existente; no se ejecuta al arrancar y no se ha aplicado automáticamente a Neon. El JWT queda solo en memoria y la cookie almacena un secreto aleatorio cuyo hash está en PostgreSQL. El diario tiene persistencia propia en PostgreSQL; revisar su sección de instalación. Otros paneles todavía pueden mostrar ejemplos.

Para instalaciones existentes, aplicar una vez el indice de correos sin distincion de mayusculas (no borra registros) y, para el modulo de talleres, sus migraciones en orden (005, 006, 007, 011, 012, 013, 014 y 015). Las migraciones con acentos (005_talleres.sql) deben enviarse como bytes crudos: PowerShell reencodea `Get-Content` y romperia el CHECK de modalidad. `cmd /c type ... |` evita esa reencoding:

```powershell
Get-Content -Raw backend/migrations/001_usuario_correo_normalizado.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1
cmd /c "type backend\migrations\005_talleres.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\006_talleres_recursos.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\007_talleres_ediciones.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\011_talleres_solicitudes.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\012_talleres_fichas.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\013_talleres_comentarios.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\014_talleres_orden.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
cmd /c "type backend\migrations\015_talleres_palabras_clave.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"
```
Para la apertura de fichas, tras respaldar `auth_db`, aplicar una sola vez `031_fichas_activacion.sql` con el mismo patrón de bytes crudos; los volúmenes nuevos usan `docker-init/34-fichas-activacion.sql`.

Los volumenes nuevos ya incluyen ese indice. Si hay correos duplicados anteriores, la migracion falla y se deben revisar antes de continuar; no elimina usuarios. Para abrir las cuentas de ejemplo antiguas, usar explicitamente `AUTH_MODE=demo`; ese modo deshabilita el registro y no consulta PostgreSQL. En modo PostgreSQL no existe acceso alternativo con `demo123`.

Pruebas: `backend/.venv/Scripts/python.exe backend/smoke_test.py` comprueba el modo demo. `backend/postgres_smoke_test.py` requiere una base aislada cuyo `DB_NAME` comience por `nura_auth_test_` y las variables de conexion configuradas; crea y modifica exclusivamente datos sinteticos de esa base.

## Acceso con Google (configuracion pendiente)
El boton compartido de registro/login y la validacion del backend usan Google Identity Services. Solo se activa al definir GOOGLE_CLIENT_ID en backend/.env. Ver [configuracion y alcance](docs/GOOGLE_SIGNIN.md). Aplicar backend/migrations/002_google_signin.sql a volumenes existentes. No se vinculan automaticamente correos de cuentas locales. La verificacion con una cuenta real necesita crear el cliente web de Google; las pruebas locales usan firmas y certificados controlados en una base aislada.

## Cuenta local de especialista para el equipo

Con PostgreSQL iniciado y backend/.env configurado, ejecutar desde la raíz:

```powershell
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\seed_demo.py --local-demo
```

Crea `nutriologa@nura.com` / `demo123` con rol Nutrióloga, exclusivamente para pruebas locales. Si el correo ya existe, no modifica su contraseña ni su rol. Ver [guía de la cuenta de demostración](docs/CUENTA_DEMO.md).


## Actividades del paciente (Disponibles y Mis actividades)

En **Disponibles** la paciente consulta las actividades publicadas con fecha de inicio de hoy en adelante en la zona America/Mazatlan o sin fecha definida (las que ya comenzaron no se listan). Puede buscar, abrir la ficha, ver su vista previa y postularse. La especialista ve la solicitud en **Actividades → Administrar → Solicitudes**. Si la actividad es gratuita, al aceptar se confirma la inscripción. En actividades con precio, aprobar reserva un lugar durante 48 horas al precio de ese momento. La paciente ve **Pendiente de pago** y la fecha límite. Si vence, el lugar queda disponible. Si la paciente adjunta un comprobante a tiempo, el lugar se mantiene reservado durante la revisión. En **Pagos**, la especialista que creó la actividad o aprobó la solicitud confirma el pago manualmente o solicita otro comprobante con motivo y un nuevo plazo de 48 horas. Al confirmar, se habilita el acceso en Mis actividades.

En cada actividad de pago la profesional puede activar **«Confirmar la inscripción al recibir el comprobante»**. Con el interruptor activo, al subir el archivo la paciente queda inscrita de inmediato; el comprobante sigue en **Pagos** para revisión, desde donde se puede pedir otro (vuelve a pendiente y puede resubir) o dar de baja a la participante. El interruptor nace apagado, solo se ofrece cuando la actividad tiene costo y una actividad gratuita siempre lo guarda apagado. El Inicio de la nutrióloga muestra el pendiente **«Pago por revisar»** con acceso directo a **Actividades**, tanto para comprobantes automáticos como manuales. No hay pasarela ni verificación bancaria: confirmar significa que se recibió un archivo con formato válido.

La migración `backend/migrations/032_actividades_pago_automatico.sql` (espejo `docker-init/35-actividades-pago-automatico.sql`) agrega `taller.confirmacion_automatica boolean NOT NULL DEFAULT false`. Se aplicó a `auth_db` local con respaldo previo; en otras instalaciones se aplica de forma explícita y previo respaldo, nunca automáticamente al arrancar.

El Inicio de la nutrióloga también muestra un aviso dentro de **TUS ACTIVIDADES** cuando una paciente quiere ingresar a una actividad y la solicitud sigue pendiente: «N paciente(s) quiere(n) ingresar a una actividad», con **Revisar solicitudes** hacia **Actividades**. Solo cuenta solicitudes de actividades no cerradas; las reservas de pago tienen su propio aviso «Pago por revisar». El contador se actualiza al entrar al Inicio, al enfocar o hacer visible la pestaña y cada 30 segundos, reutilizando `GET /api/v1/workshops`: no hay correos, push, campana ni tabla de notificaciones nueva.

El Inicio de la paciente muestra **«Tu solicitud fue aprobada»** (o «Necesitamos otro comprobante») dentro de **Tus actividades** cuando una actividad de pago quedó en `Pendiente de pago` o `Requiere otro comprobante`. El aviso dice que tiene un lugar reservado, muestra el rango configurado de fechas de pago y la fecha exacta en que debe subir el comprobante, devuelta por `GET /api/v1/actividades/{id}/pago`. **Subir comprobante** abre esa actividad en **Actividades → Disponibles** con el formulario ya existente; mientras el servidor tenga `pago_abierto=false`, el botón está deshabilitado y se indica cuándo se habilita. La lista y el plazo se refrescan al enfocar/visibilizar la pestaña y cada 30 segundos. «Tus actividades» del Inicio es solo un resumen: muestra hasta cuatro elementos contando juntos los avisos de pago y las inscripciones vigentes (los pagos tienen prioridad); para ver todo se usa únicamente «Ver mis actividades» y el listado completo sigue en Actividades → Mis actividades → Vigentes. Es un aviso interno: no hay correo, push ni campana nuevos. Si en una instalación «Aprobar y reservar» decía «No se pudo consultar la base de datos», verificar que `auth_db` tenga aplicada la migración `030_datos_bancarios_transferencia.sql` (tabla `cuenta_transferencia_especialista`) antes de buscar una falla de conexión.

El catálogo y el panel profesional usan la misma tabla de inscripciones. Después de las migraciones 011–015 de talleres, aplica 016_integrar_postulaciones.sql en auth_db para copiar las solicitudes de versiones anteriores. Las decisiones existentes tienen prioridad. La migración 017_actividades_tipo_cupos.sql agrega el calendario por modalidad. Después aplica 018_actividades_costo_acceso.sql para el costo y el acceso y 019_actividades_reserva_pago.sql para las reservas de pago. Aplica 020_actividades_comprobantes.sql para la carga y revisión privada de PDF, JPG o PNG de hasta 10 MB. Los datos de transferencia se administran desde el Perfil de la nutrióloga; `030_datos_bancarios_transferencia.sql` crea su cuenta persistente y los snapshots de las reservas. Si la instalación local conserva las columnas tema y edicion, la 017 también agrega palabras_clave y conserva esas columnas, así que para esa instalación se puede omitir la 015. Los volúmenes nuevos se inicializan con las migraciones de cursos en docker-init.

La prueba aislada backend/actividades_smoke_test.py valida el catálogo, el envío, la revisión y la recuperación de solicitudes anteriores con una base temporal.

## Diario con persistencia

El diario del paciente guarda y consulta registros reales en `diary_db.public.diario` usando el backend principal (puerto 8000). No requiere arrancar el esqueleto de `diary_service`. La cuenta autenticada se resuelve contra `patients_db.public.paciente`; si no tiene perfil de paciente, se crea uno al abrir el diario. Una cuenta profesional no puede utilizar estas rutas. La única nutrióloga activa consulta las entradas nuevas y anteriores desde el expediente, con acceso de lectura.

Para una base existente, ejecutar una vez desde `backend`: `.\.venv\Scripts\python.exe migrate_diary.py`. Lee las credenciales privadas de `backend/.env` y aplica las migraciones 004 y 007 de especialistas en auth_db, las migraciones 004 y 006 en diary_db y las migraciones 005, 008, 009 (datos generales) y 010 (valoración nutricional) en patients_db, sin borrar registros. Si existen varios pacientes para una cuenta, primero debe revisarse esa relación; la migración no los fusiona. Los volúmenes nuevos aplican automáticamente los scripts de diario y expediente de `docker-init/`, incluidos `12-datos-generales.sql` y `13-valoracion-nutricional.sql`. No eliminar el volumen Docker para actualizar.

Opcionalmente definir `PATIENTS_DB_NAME` y `DIARY_DB_NAME` en backend/.env; los valores predeterminados son patients_db y diary_db y comparten DB_HOST, DB_PORT, DB_USER y DB_PASSWORD del backend. MongoDB conserva el alcance del equipo; este módulo utiliza el esquema PostgreSQL ya existente.

Rutas autenticadas: GET /diario (limit y offset), GET /diario/{id}, POST /diario, POST /diario/{id}/editar y POST /diario/{id}/eliminar. Todas filtran por el paciente propietario. POST /diario exige una UUID solicitud para que reintentar el mismo envío no duplique el registro. La fecha lleva zona horaria; la pantalla la convierte a la hora local. La fecha futura se rechaza con un margen de un minuto por diferencias de reloj. Se exige momento del día y alimento; emociones y reflexiones son opcionales, pero seleccionar Otro exige describirlo. La lista carga 50 registros por página. Editar/eliminar requiere propiedad del registro; eliminar pide confirmación dentro de la pantalla.

Prueba aislada: `.\.venv\Scripts\python.exe diary_smoke_test.py`. Crea tres bases temporales con prefijo nura_diary_test_, verifica CRUD, aislamiento entre pacientes, JWT, validaciones y reintentos concurrentes, y retira sus bases al terminar. No escribe en las bases clínicas locales.

GET /especialista/diario y GET /especialista/diario/{id} verifican que la cuenta sea la única nutrióloga activa. El diario se comparte automáticamente, incluidas las entradas anteriores. Si no hay una nutrióloga activa o hay varias, el acceso profesional queda bloqueado hasta corregir la configuración.

El formulario avisa al abandonar cambios pendientes dentro de NURA y al recargar o cerrar la pestaña. Seguir escribiendo conserva las respuestas en memoria. Un fallo de guardado permite reintentar con el mismo identificador de solicitud. El aviso no sustituye un borrador recuperable después de cerrar el navegador.

## Pacientes y expedientes persistentes

La nutrióloga activa entra en Pacientes para buscar por nombre o correo y ordenar por próxima cita, última consulta registrada o nombre. Las pacientes sin fechas quedan al final. La lista y la pestaña Consultas leen las citas de PostgreSQL mediante SCHEDULE_DB_NAME, cuyo valor predeterminado es schedule_db. El calendario general del panel profesional todavía utiliza sus propios ejemplos.

El expediente conserva su relación en patients_db.paciente.id_expediente. La creación bloquea la fila de la paciente durante la transacción para evitar duplicados. La edición de motivo de consulta y antecedentes exige la versión leída y rechaza una versión desactualizada. Los campos anteriores del expediente permanecen guardados. Los expedientes antiguos sin fecha original muestran Fecha no registrada.

Desde Agenda, **Abrir expediente** abre la cita en **Citas y notas**. Desde Notas de esta cita se pueden guardar notas de seguimiento, incluso con pago pendiente. En `backend/.env`, `SCHEDULE_DB_NAME` debe coincidir con `DB_NAME` de Agenda. La migración `021_expediente_agenda_origen.sql` se aplica en `patients_db` y separa notas por la base de origen; las notas anteriores conservan su vínculo con `schedule_db`. Las notas guardan autora, fecha y una consulta opcional. Las solicitudes repetidas de la misma nota usan una UUID y producen una sola nota. El diario está dentro del expediente y muestra las entradas de esa paciente para la nutrióloga activa, con filtros por fecha y momento del día. Los controles de acceso se validan en cada petición.

Rutas profesionales disponibles en /docs. GET /pacientes admite q, orden, limit y offset. GET /pacientes/{usuario} abre el expediente. POST /pacientes/{usuario}/expediente crea uno si aún no existe. POST /pacientes/{usuario}/expediente/editar actualiza los campos con control de versión. GET /pacientes/{usuario}/consultas consulta la agenda. GET y POST /pacientes/{usuario}/notas consultan y agregan notas.

El lector de agenda admite el esquema nuevo con fecha_inicio y estados explícitos, y el esquema anterior con fecha_cita, estado_cita y consulta.fecha_consulta. Las citas antiguas se presentan como Registrada porque su booleano no expresa los estados nuevos. El desbloqueo por primera cita confirmada se mantiene pendiente para la fase final de pruebas acordada.

## Resumen de seguimiento con Ollama local

Instala Ollama en el equipo donde corre FastAPI. En PowerShell ejecuta `ollama pull qwen3:4b`. Para usar Ollama solo en local, configura `OLLAMA_NO_CLOUD=1` en las variables de usuario y reinicia Ollama. NURA envía solicitudes únicamente al servidor local.

En `backend/.env`, agrega `AI_SUMMARY_ENABLED=true` y, si hace falta, `OLLAMA_BASE_URL=http://127.0.0.1:11434`. Reinicia FastAPI. Cada compañero usa su propia instalación y modelo descargado. Para un equipo que tarde mucho con el modelo predeterminado, ejecuta `ollama pull qwen3:1.7b` y agrega `OLLAMA_MODEL=qwen3:1.7b` a `backend/.env`. La función está desactivada por defecto.

Como nutrióloga, abre **Pacientes → Ver expediente → Resumen con IA**. Selecciona el periodo, las fuentes y el enfoque. Puedes incluir notas de seguimiento vinculadas a citas y entradas del diario compartidas con la nutrióloga. El borrador usa hasta diez registros en total (hasta cinco por fuente si eliges ambas) y un máximo de 750 caracteres por registro. Revisa el texto y pulsa **Aprobar y guardar** para añadirlo a **Notas**. El modelo recibe texto libre de las fuentes seleccionadas con enmascaramiento básico de datos identificativos, que no equivale a anonimizarlo. Para probar, usa expedientes ficticios.
