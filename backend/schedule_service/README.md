# Servicio de agenda (etapa 2B backend)

Servicio FastAPI independiente; no está integrado en la API principal. El frontend lo consume directamente con `VITE_AGENDA_URL` y un JWT persistente compartido. Además de disponibilidad y reservas, la etapa 2B incluye solicitudes con aceptación/contrapropuesta, cancelación, reagendas individuales y cambios de franja que afectan varias citas. Los cambios multi-cita esperan la decisión de todas las personas afectadas. La interfaz está adaptada y verificada en navegador sobre una base PostgreSQL aislada. El informe de cierre de la etapa 1 está en [REPORT.md](REPORT.md).

## Configuración local

Desde `backend/schedule_service`, instalar las dependencias con `..\.venv\Scripts\python.exe -m pip install -r requirements.txt`. Copiar `.env.example` a `.env` sin subirlo a Git. Configurar la conexión a PostgreSQL, `DB_NAME` para agenda, `AUTH_DB_NAME` para autenticación y `PATIENTS_DB_NAME` para pacientes. Las tres bases deben estar en el mismo servidor con el usuario configurado; este debe poder consultar `usuario` y `especialistas` en autenticación y `paciente` en pacientes.

Configurar `JWT_SECRET` con el mismo valor privado y estable de la API principal. Una clave efímera generada por la API principal no es compartida automáticamente. Si falta la clave, los endpoints protegidos responden 503; no se aceptan tokens de modo demo, cuyas identidades no son persistentes.

La autenticación requiere `backend/migrations/004_especialistas_admin.sql`. Agenda requiere además 005 y 007 en `schedule_db`, 006 en `patients_db`, y **011–018 en `schedule_db`**, en ese orden. Sus equivalentes de instalación nueva son `docker-init/08`–`10` y `14`–`21` de agenda. Los pagos añaden `backend/migrations/019_schedule_pagos.sql` (equivalente `docker-init/22-schedule_pagos.sql`). Revisar y respaldar antes de aplicar a una base existente; no borrar el volumen. Una base sin el esquema requerido provoca 503, no acceso alternativo. Las migraciones 005–007 se aplicaron al volumen local el 06-11-2026. El 11-11-2026 se verificó en modo de solo lectura que las estructuras de 011–018 ya existen en `schedule_db`; esta sesión no volvió a ejecutarlas. La migración 019 se probó solo en PostgreSQL desechable y no se aplicó al volumen local.

Desde `backend/schedule_service`, con el entorno y variables configurados:

```powershell
..\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001
```

## Acceso y limitaciones

La etapa 2A añade CORS limitado a `FRONTEND_ORIGIN` (por defecto `http://localhost:5173`) para `GET`, `POST`, `PUT` y `PATCH` con `Authorization` y `Content-Type`. `frontend/.env.example` contiene `VITE_AGENDA_URL=http://localhost:8001`; mantener el servicio de agenda y la API principal activos por separado. El modo `AUTH_MODE=demo` de la API principal no proporciona identidades persistentes para agenda.

`GET /api/agenda/especialistas` requiere un paciente persistente vinculado y devuelve todas las especialistas activas con `id_especialista`, `nombre`, `especialidad` (rol) y `precio_centavos` (`null` si no hay tarifa). No ofrece datos de administración ni supone un máximo de dos profesionales. El listado y detalle propios de citas de una especialista incluyen `nombre_paciente` obtenido de la cuenta vinculada; los pacientes nunca reciben este campo y no se exponen datos clínicos. Los registros sin vínculo vigente pueden mostrar nombre nulo.

El frontend solicita hasta 100 citas recientes, incluidas anteriores. No es un historial clínico completo ni una prueba de asistencia, y aún no hay paginación. El paciente obtiene Meet solo al elegir una cita virtual confirmada y solicitar `/conferencia`; el worker debe estar en marcha para prepararla. La API permite cancelar, reagendar y cambiar franjas que afectan varias citas; el worker de solicitudes debe procesar vencimientos y consenso de cambios. La interfaz refleja los estados del contrato; los workers deben desplegarse por separado.

`POST /api/agenda/disponibilidad` y `GET /api/agenda/disponibilidad/{id_especialista}` requieren un JWT persistente válido y un registro de especialista activo en `auth_db`. El identificador del especialista se obtiene de la base, no se deduce del identificador del usuario; el identificador suministrado debe coincidir. Por ahora solo se permite a cada especialista consultar y modificar su propia disponibilidad. La consulta de horarios por pacientes usa la identidad de la sesión y se describe más abajo.

`POST /api/agenda/excepciones` registra una excepción para la especialista autenticada; no acepta un identificador de especialista. `GET /api/agenda/excepciones` lista únicamente sus propias excepciones. Para bloquear un día enviar `fecha` y `disponible: false`, sin horas; para un horario especial enviar `disponible: true` y `hora_inicio` y `hora_fin` locales, sin zona horaria y en orden. `motivo` es opcional (hasta 255 caracteres). La restricción existente permite una excepción por especialista y fecha; una segunda solicitud responde 409, sin reemplazar la anterior.

Estas rutas solo registran y consultan excepciones: todavía no calculan horarios efectivos ni comprueban conflictos con disponibilidades o citas existentes. Esa interacción y su zona horaria deben definirse antes de usar las excepciones para reservar. Por ahora no hay operaciones para editar o eliminar excepciones.

La dependencia interna `patient_identity` valida el JWT persistente, confirma el rol en autenticación y busca exactamente un registro de `paciente` vinculado por `id_usuario`. Si falta o hay duplicados, devuelve 409; si no se puede consultar la base, 503. Protege horarios, reservas y acceso virtual, pero no crea ni modifica registros de paciente. El registro actual de cuentas no crea este vínculo: use el comando explícito de vinculación descrito más abajo.

El servicio protege las reservas simultáneas con exclusiones de PostgreSQL por especialista y por paciente, además de bloqueos de la API. La existencia del JWT y la autorización no equivalen a preparación para producción.

## Consultorio propio — preparación de etapa 2B

`GET /api/agenda/consultorio` y `PUT /api/agenda/consultorio` requieren una especialista activa y actúan solo sobre su propio consultorio. El GET devuelve `{"consultorio": null}` si todavía no se ha configurado. El PUT recibe `{"ubicacion": "Consultorio 1", "direccion": "Calle 1"}`; ambos campos son obligatorios y no vacíos. Guardar la configuración no modifica citas ni franjas existentes. Las nuevas solicitudes presenciales copian la ubicación y dirección configuradas en el momento de la solicitud; si no hay consultorio se ofrece solo modalidad virtual.

Para una base existente, revisar y respaldar `schedule_db` antes de aplicar una sola vez `backend/migrations/011_schedule_consultorio.sql`; `docker-init/14-schedule_consultorio.sql` es el equivalente para una instalación nueva. No se crean ubicaciones por defecto. Migración, equivalencia y rutas probadas en PostgreSQL aislado; estructura presente en el volumen local según verificación de solo lectura del 11-11-2026.

### Solicitudes pendientes — infraestructura en desarrollo

La migración `backend/migrations/012_schedule_solicitudes.sql` y su equivalente `docker-init/15-schedule_solicitudes.sql` añaden un vencimiento opcional y permiten citas virtuales pendientes sin enlace. Las citas pendientes anteriores conservan el vencimiento nulo: no se les inventa un plazo. La operación de vencimiento procesa solo pendientes con plazo explícito, usa bloqueo por fila y libera el intervalo al vencer. Probado en PostgreSQL aislado; su estructura está presente en el volumen local según la comprobación de solo lectura del 11-11-2026.

`worker_solicitudes.py` procesa lotes de hasta 100 registros, en un proceso separado, con `--una-vez` o en bucle con `--intervalo` (20 segundos por defecto). Cada pasada confirma o revierte el lote. Las solicitudes y contrapropuestas vencen dos horas después de crearse; el worker las cancela y libera el horario al procesarlas. Sin worker, o mientras espera la siguiente pasada, una solicitud vencida no puede aceptarse pero puede seguir reteniendo el horario. No activar este worker sobre una base de trabajo sin revisar la migración, respaldar y obtener autorización.

`POST /api/agenda/citas/{id_cita}/aceptar` permite a la especialista activa aceptar una solicitud propia `pendiente` con `solicitud_vence` explícito, antes del vencimiento y antes del inicio. El plazo se comprueba después de bloquear la fila, independientemente del worker: en el instante exacto de vencimiento ya no puede aceptarse. Una presencial pasa a `confirmada`; una virtual pasa a `preparando` y el worker Meet debe generar una conferencia antes de confirmarla. No se llama a Google en la petición ni se envían notificaciones. Una cita ajena responde 404; una vencida, antigua sin plazo, iniciada o en estado incompatible responde 409. Esta ruta requiere las migraciones 012 y 014.

### Rechazo con contrapropuesta

La migración 014 agrega el vínculo entre la solicitud rechazada y la nueva cita propuesta; `docker-init/17-schedule_contrapropuestas.sql` es su equivalente para instalación nueva. **No se ha aplicado al volumen local.**

Para elegir un bloque, la especialista consulta `GET /api/agenda/citas/{id_cita}/horarios-propuesta?fecha_inicio=2030-06-03&fecha_fin=2030-06-03&zona_horaria=UTC`. Devuelve los bloques de sus franjas que no chocan con otras citas de la especialista ni del paciente, excluyendo de la comprobación la solicitud original que será rechazada. Incluye instantes UTC y locales, duración y franja; no expone citas ni datos de terceros. La consulta es una fotografía: el rechazo vuelve a verificar el bloque y la base resuelve carreras.

La especialista rechaza una solicitud propia pendiente con `POST /api/agenda/citas/{id_cita}/rechazar` y un cuerpo como:

```json
{"motivo": "No puedo atender a esa hora", "tipo": "bloque", "inicio_utc": "2030-06-03T16:00:00Z"}
```

`motivo` es obligatorio; `tipo` es `bloque` o `manual`. Un bloque debe coincidir con un bloque reservable de la especialista; una propuesta manual conserva la duración de la cita original y no debe cruzar ninguna franja establecida. Para datos anteriores sin zona conocida se rechaza de forma conservadora. Ambas alternativas requieren al menos dos horas antes de su inicio y conservan la modalidad de la solicitud. La presencial toma los datos actuales del consultorio fijo. La solicitud original se cancela y el horario propuesto se retiene **en la misma transacción**: ante un conflicto, ninguna de las dos operaciones se confirma. El 201 devuelve `id_cita_original`, `id_cita_propuesta`, `estado` y `solicitud_vence`.

`GET /api/agenda/contrapropuestas` lista hasta 100 contrapropuestas propias para paciente o especialista, con motivo, tipo, instantes UTC, modalidad, estado y vencimiento. La propuesta tiene un nuevo `id_cita_propuesta`; solo el paciente propietario puede decidir mediante `POST /api/agenda/contrapropuestas/{id_cita_propuesta}/aceptar` o `/rechazar`. Aceptar confirma la presencial o inicia la preparación de Meet virtual; rechazar cancela y libera el horario. Una propuesta vencida no admite decisión y el worker la libera al procesarla. La especialista no puede aceptar su propia contrapropuesta por el endpoint de aceptación de solicitudes. No se envían avisos.

Una propuesta manual vigente impide crear una franja nueva solapada y bloquea escrituras del modelo anterior en su período. Una candidata de franja rechazada por este motivo se informa con `contrapropuesta_manual_ocupada`; tras cancelarse la propuesta, ese impedimento desaparece.

### Reagenda individual presencial o virtual

La migración `016_schedule_reagendas.sql` registra el vínculo entre la cita original y el horario retenido; `017_schedule_reagenda_virtual.sql` incorpora la preparación virtual y evita otra solicitud activa mientras se prepara. Sus equivalentes de instalación nueva son `docker-init/19` y `20`. Las estructuras se verificaron en el volumen local; no volver a ejecutar estas migraciones sin revisar el destino. Se admiten citas presenciales o virtuales confirmadas. Una virtual sin operación verificable, sin enlace o con evento inconsistente responde 409 para revisión.

Paciente y especialista pueden consultar bloques mediante `GET /api/agenda/citas/{id_cita}/horarios-reagenda?fecha_inicio=2045-01-03&fecha_fin=2045-01-03&zona_horaria=UTC`. La consulta descuenta conflictos de ambas personas, incluida la cita original, sin revelar datos de otras citas. Es una fotografía y no reserva el bloque.

Para solicitar el cambio, cualquiera de las partes envía `POST /api/agenda/citas/{id_cita}/reagendas` con `{"inicio_utc":"2045-01-03T10:00:00Z"}`. El paciente debe solicitar con al menos **6 horas** antes del inicio original y la especialista con **3 horas**; ambos límites son inclusivos y se comparan como instantes. La alternativa debe ser un bloque reservable distinto y no solapado y comenzar al menos dos horas después de la solicitud; una presencial requiere consultorio configurado. Conserva la modalidad de la cita original. La solicitud responde 201 con `id_reagenda`, `id_cita_original`, `id_cita_propuesta`, `estado` y `solicitud_vence`. Solo hay una solicitud activa por cita; ambos horarios permanecen ocupados mientras se decide y, si es virtual, mientras se prepara el Meet nuevo.

`GET /api/agenda/reagendas` devuelve hasta 100 solicitudes propias, identificadores, modalidad y estado. Solo la otra parte puede usar `POST /api/agenda/reagendas/{id_reagenda}/aceptar` o `/rechazar`. La aceptación presencial cancela la cita original y confirma **una cita nueva con otro ID**, vinculada por la reagenda. La aceptación virtual devuelve `estado: "preparando"`: conserva la original y su Meet mientras `worker_meet.py` prepara una conferencia nueva con otra operación. Solo cuando está lista y ambas citas siguen vigentes, el worker confirma la nueva cita, cancela la original y encola el retiro del evento anterior en una transacción; el retiro externo puede permanecer pendiente de verificación. Si la preparación falla o ya comenzó una cita, se cancela solo la alternativa, se encola su limpieza y se conserva la original. No se modifica un expediente ni se afirma que una consulta haya ocurrido.

Al rechazar o vencer la solicitud se cancela solo la alternativa y se conserva la original. Si se cancela la cita original, también se cancela la retención y, cuando corresponda, se encolan los retiros de ambos eventos; cancelar la alternativa conserva la original. El vencimiento requiere `worker_solicitudes.py`: sin él, una solicitud vencida no puede aceptarse, pero puede seguir reteniendo el bloque hasta procesarse. La lista de citas también contiene la retención pendiente o en preparación; el cliente debe correlacionarla con `GET /reagendas` y no presentarla como una reserva independiente. No se envían notificaciones. El flujo se probó con PostgreSQL aislado y Google simulado; además, la reagenda virtual pasó una prueba opt-in integrada con Google real el 11-11-2026, cuyos dos eventos sintéticos se retiraron.

### Cambio de franja con varias citas

La migración `018_schedule_cambios_franja.sql` y `docker-init/21-schedule_cambios_franja.sql` añaden el estado persistente del cambio y sus citas afectadas. La estructura se verificó en el volumen local; no volver a ejecutar la migración sin revisar el destino. `POST /api/agenda/franjas/{id_franja}/cambios` registra la propuesta. Si una franja contiene citas confirmadas afectadas, queda `pendiente` y la franja completa se bloquea para nuevas reservas y reagendas mientras esperan respuesta; las citas existentes no cambian al crear el cambio.

Para cada cita afectada, la especialista envía `POST /api/agenda/cambios-franja/{id_cambio}/reagendas` con `id_cita` e `inicio_utc`. La persona al otro lado decide por los endpoints habituales de reagenda. `GET /api/agenda/cambios-franja/{id_cambio}` consulta progreso; `POST .../descartar` descarta manualmente y `GET /api/agenda/franjas/{id_franja}/cambios` lista cambios. `worker_solicitudes.py` aplica la franja solo cuando todas las reagendas se aceptaron y quedaron completas. Un rechazo, vencimiento o cancelación descarta el cambio; las reagendas ya completadas no se revierten y las solicitudes aún pendientes se limpian. Si no hay citas afectadas, la franja se modifica de inmediato. Verificación de consenso, rechazo, expiración, limpieza y carreras en `test/pruebas_cambios_franja_postgres.py` con PostgreSQL desechable.

### Pagos manuales de citas

La migración aditiva `backend/migrations/019_schedule_pagos.sql` agrega tarifas por especialista, el snapshot de importe y metadatos/bytes privados del comprobante. Para bases nuevas, `docker-init/22-schedule_pagos.sql` mantiene las mismas restricciones. La 019 ya está aplicada en el volumen local. Antes de usarla en otra base, verificar el destino, respaldar y aplicar una sola vez después de 018. No borrar volúmenes.

Los datos de transferencia se editan en **Perfil → Datos para recibir transferencias**. La configuración persistente es compartida con Actividades; al aceptar una cita pagada se guarda una copia bancaria en la cita. `backend/migrations/025_schedule_datos_bancarios.sql` agrega los snapshots a `schedule_db`; `backend/migrations/030_datos_bancarios_transferencia.sql` crea la cuenta en `auth_db` y los snapshots de Actividades; `docker-init/33-datos-bancarios-transferencia.sql` es para volúmenes nuevos. Estas migraciones ya se aplicaron a las bases locales tras respaldo verificado. Pagos existentes sin snapshot se identifican y advierten que los datos originales no se pueden verificar. La referencia es `NURA-CITA-{id_cita}`. La especialista configura una tarifa única desde **Agenda profesional → Definir disponibilidad**; por API usa `PUT /api/agenda/tarifa` con `precio_centavos` (0–99,999,999) y `GET` devuelve su propia tarifa. El mismo importe aplica a sus citas nuevas, presenciales o virtuales, en cualquier fecha. La tarifa `0` hace la cita gratuita; sin fila de tarifa no se permite reservar. El catálogo de pacientes incluye `precio_centavos` o `null` y cada cita conserva el importe capturado al solicitarla; actualizar la tarifa no cambia citas ya creadas.

En citas con importe mayor que cero, la aceptación profesional crea estado `pendiente_pago` y plazo de 48 horas; el horario sigue ocupado. `GET /api/agenda/citas/{id_cita}/pago` devuelve instrucciones solo a la paciente propietaria. `POST .../pago/comprobante` recibe el campo multipart `archivo`: PNG, JPEG o PDF, extensión y MIME concordantes, firma reconocida y máximo 10 MiB. Los bytes quedan en PostgreSQL, no en disco/Drive. `GET .../pago/comprobante/{version}` permite descargar solo a la especialista de esa cita y solo la versión actualmente en revisión. Las respuestas privadas y archivos enviados incluyen `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`.

La especialista consulta `GET /api/agenda/pagos` y decide con `PATCH /api/agenda/citas/{id_cita}/pago`: `{ "accion": "confirmar", "version": 1 }` o `{ "accion": "pedir_otro", "version": 1, "motivo": "..." }`. El motivo es obligatorio para pedir otro comprobante; la sustitución incrementa la versión y renueva 48 horas. Un comprobante obsoleto, cita ajena, decisión duplicada o pago vencido se rechaza sin mutación. Confirmar presencial cambia a `confirmada`; confirmar virtual inicia `preparando` y usa el worker Meet existente. `worker_solicitudes.py` procesa vencimientos de pago por lotes y cancela/libera la cita. Cancelar no inicia reembolsos.

Al aceptar una reagenda de pago ya confirmado, se transfiere el único comprobante/pago a la cita nueva; la original queda con `estado_pago=transferido`. No se vuelve a cobrar ni se automatizan devoluciones. Pruebas sintéticas de migración, tarifa, permisos, archivo, revisión/versiones, vencimiento, pago virtual y traslado están en `test/pruebas_pagos_postgres.py`; no llaman a Meet/Google.

## Vinculación explícita de pacientes

Con la migración 006 aplicada en `patients_db`, desde `backend/schedule_service` y con `.env` configurado:

```powershell
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8 --aplicar
```

Sin `--aplicar` solo diagnostica. Con `--aplicar` crea el vínculo solo si no existe; si ya hay uno, no lo modifica. Ante duplicados se detiene sin elegir ni borrar registros. La cuenta debe existir y tener rol `Paciente`; los datos deben caber en el esquema sin truncarse. El comando usa un bloqueo de la cuenta y exige la restricción de unicidad antes de escribir.

## Franjas por fecha y repetición

Requieren la tabla nueva de `backend/migrations/005_schedule_franjas.sql`, aplicada **una sola vez en la base de agenda**, no en `auth_db`. La migración crea una tabla con modalidades y datos de consultorio y la extensión `btree_gist` (requiere permisos para ello); no convierte ni elimina tablas anteriores. Para instalaciones nuevas el equivalente es `docker-init/08-schedule_franjas.sql`. Se aplicó al volumen local tras respaldarlo; en otros entornos, respaldar y comprobar el destino antes de aplicarla.

`POST /api/agenda/franjas` identifica a la especialista desde su sesión. Ejemplo para una fecha con dos franjas:

```json
{
  "tipo": "fecha",
  "fecha": "2030-01-07",
  "zona_horaria": "America/Mexico_City",
  "franjas": [
    {"hora_inicio": "09:00", "hora_fin": "13:00", "duracion_minutos": 60},
    {"hora_inicio": "15:00", "hora_fin": "18:00", "duracion_minutos": 60}
  ]
}
```

Las franjas nuevas son reservables sin configurar modalidad: el paciente elige modalidad al solicitar. Por compatibilidad, la API aún admite y conserva los antiguos campos `modalidades`, `ubicacion` y `direccion`, pero ya no determinan la modalidad ni el consultorio de una solicitud nueva. La migración 013 deja reservables las franjas anteriores que tenían modalidades y mantiene sin publicar las anteriores sin modalidades. `GET /franjas` incluye `reservable`; el `PUT` anterior permite configurar una franja propia y habilitarla explícitamente, siempre que no afecte citas vigentes.

Para repetir, sustituir `tipo` y `fecha` por `"tipo": "repeticion"`, `"fecha_inicio": "2030-01-07"`, `"fecha_fin": "2030-02-04"` y `"dias_semana": [1, 3]` (lunes y miércoles). Las fechas de inicio y fin son inclusivas. Cada franja válida se materializa por fecha, con un `grupo_id` generado para la solicitud de repetición.

Límites técnicos iniciales: hasta 366 días inclusivos, 32 franjas de entrada y 1.000 candidatos por solicitud. No son reglas de anticipación de citas. La duración debe ser positiva y caber en la franja; las franjas son del mismo día local. Se rechazan horas ambiguas, inexistentes y franjas que atraviesan un cambio de horario.

Una solicitud estructuralmente válida responde **200**, incluso si algunos o todos los candidatos se rechazan. Devuelve `grupo_id`, contadores `guardadas`/`rechazadas` y `resultados` por fecha y franja, con `id_franja` o un código `error`:

- `hora_inexistente`, `hora_ambigua`, `cambio_horario` o `fecha_fuera_rango`: esa fecha no puede representar la franja solicitada inequívocamente.
- `franja_solapada`: hay una franja del mismo especialista que se cruza en UTC, incluso dentro de la misma solicitud. Las franjas adyacentes sí se permiten: intervalos `[inicio, fin)`.
- `modelo_anterior_requiere_revision`: esa fecha tiene disponibilidad anterior o una excepción sin política de conversión acordada; se preservan los datos sin adivinar su zona.

Las candidatas se procesan por fecha, hora inicial y final; ante solapamientos internos se conserva la primera válida en ese orden. Las fechas y franjas válidas se confirman juntas; un fallo inesperado de base o de commit revierte la solicitud completa y responde **503**, sin declarar éxitos. Una entrada inválida o fuera de los límites responde **422**.

`GET /api/agenda/franjas?fecha_inicio=2030-01-01&fecha_fin=2030-01-31` consulta únicamente las franjas de la especialista autenticada. Incluye fecha/hora local, zona, instantes UTC, grupo, modalidades y datos de consultorio. Aún no resta citas ocupadas ni es una ruta de horarios reservables.

`PUT /api/agenda/franjas/{id_franja}` conserva por compatibilidad los datos anteriores de modalidades y consultorio y habilita explícitamente la franja. Estos datos ya no determinan la modalidad de nuevas citas. Si la franja no existe responde 404, si es ajena 403 y si tiene citas vigentes que se cruzan responde 409 sin modificar nada. `DELETE /api/agenda/franjas/{id_franja}` permite retirar una franja de la especialista autenticada solo si no tiene citas activas (`pendiente`, `pendiente_pago`, `confirmada` o `preparando`) ni cambios pendientes. Citas canceladas y completadas no impiden eliminarla y sus registros no se borran. Una franja con historial de cambios vinculado se conserva y responde 409. La comprobación y el borrado son atómicos bajo el bloqueo compartido con reservas. Los escritores de disponibilidad de la API se serializan por especialista y PostgreSQL impide solapamientos entre franjas nuevas con una restricción de exclusión. Las rutas anteriores rechazan con **409** las fechas que ya contienen franjas nuevas; no mezclar ambos modelos manualmente.

## Consulta de horarios para pacientes

```text
GET /api/agenda/horarios?id_especialista=31&fecha_inicio=2030-01-07&fecha_fin=2030-01-07&zona_horaria=America/Cancun
Authorization: Bearer <token persistente del paciente>
```

La especialista debe existir y estar activa; de lo contrario responde **404**. El paciente debe tener un único vínculo válido en `patients_db`. No se admite seleccionar a otro paciente: se utiliza la identidad de la sesión. La consulta requiere las migraciones de agenda hasta la 013.

La consulta divide las franjas nuevas en bloques de `duracion_minutos`, anclados a su inicio, y descarta sobrantes. Excluye los bloques que comienzan en menos de dos horas y los que se cruzan con citas pendientes, confirmadas o completadas de esa especialista **o del propio paciente**, incluso con otra especialista. El límite de dos horas es inclusivo. Las citas canceladas no bloquean. Los intervalos son `[inicio, fin)`: una cita que termina al comenzar un bloque no lo ocupa.

Las fechas son del calendario del paciente en `zona_horaria`; se incluyen bloques que **comienzan** en esas fechas, aunque su final sea el día siguiente en esa zona. La respuesta contiene `id_especialista`, `zona_horaria` y `horarios`, cada uno con `id_franja`, `duracion_minutos`, `modalidades`, `ubicacion`, `direccion`, `inicio_utc`, `fin_utc`, `inicio_local` y `fin_local` (estos últimos con desplazamiento explícito). Las franjas reservables ofrecen virtual y, si la especialista configuró consultorio, también presencial. No se exponen datos, identificadores ni motivos de las citas que bloquean un horario.

Se permiten hasta **31 días inclusivos** y **5.000 horarios** por consulta. Un período inválido, una zona inválida, límites de fecha locales ambiguos/inexistentes o exceder el máximo responden **422**; no se trunca silenciosamente la lista. Un día sin franjas nuevas produce una lista vacía. Las fechas mezcladas con disponibilidad o excepciones anteriores no se publican; se requiere resolver su conversión antes de ofrecerlas. Fallos de consulta o migración ausente responden **503**, sin fallback demo.

La consulta no modifica datos ni bloquea el horario mostrado. Su disponibilidad es una fotografía: la reserva vuelve a comprobar el plazo mínimo y se protege frente a solicitudes simultáneas. Los plazos de 3 y 6 horas son para reagenda, no para nuevas reservas.

## Reserva y consulta de citas

```text
POST /api/agenda/citas
Authorization: Bearer <token persistente del paciente>
{
  "id_especialista": 31,
  "inicio_utc": "2030-06-03T15:00:00Z",
  "modalidad": "presencial",
  "zona_horaria": "America/Mexico_City"
}
```

`inicio_utc` debe ser un instante con desplazamiento explícito, estar al menos dos horas en el futuro y coincidir con el inicio de un bloque publicado por `GET /api/agenda/horarios`. La API comprueba especialista activa, franja reservable y ausencia de conflicto; para presencial exige consultorio propio configurado. La garantía final es la exclusión de PostgreSQL por especialista y por paciente, también frente a escrituras SQL directas. Un horario no disponible o ya ocupado responde **409**; identidad ausente 401, rol incorrecto 403, vínculo ausente/duplicado 409, especialista inexistente o inactiva 404 y fallo de base 503.

Una solicitud presencial o virtual queda **`pendiente`**, retiene el horario y devuelve `solicitud_vence` dos horas después de su creación. Tras la aceptación, la presencial queda confirmada; la virtual pasa a `preparando` sin enlace y el worker Meet la confirma únicamente cuando Google entrega un enlace válido. Si no lo consigue en diez minutos, libera el horario y conserva la identidad del evento para recuperación.

```text
GET /api/agenda/citas?zona_horaria=America/Mexico_City
GET /api/agenda/citas/{id_cita}?zona_horaria=America/Mexico_City
```

Pacientes y especialistas consultan solo sus propias citas; un identificador ajeno responde 404. Para especialistas, el listado excluye citas canceladas/rechazadas y solicitudes o pagos vencidos aunque el worker todavía no haya actualizado su estado; el filtro se aplica antes del límite. La lista del paciente conserva el historial. La respuesta incluye estado, modalidad, ubicación/dirección, instantes UTC y horas locales, `id_franja` y `conferencia_lista`, pero nunca el enlace.

`POST /api/agenda/citas/{id_cita}/cancelar` permite al paciente o especialista cancelar una cita propia con al menos dos horas de anticipación, incluido el límite exacto, si es una solicitud/contrapropuesta pendiente vigente sin datos de Meet, una presencial confirmada o una virtual en preparación/confirmada con identidad de evento verificable. Bloquea la fila antes de comprobar el reloj y cambia su estado a `cancelada`, liberando el intervalo. En virtuales crea en la misma transacción un retiro persistente y devuelve `retiro_evento: "pendiente"`: **no significa que Google ya haya retirado el evento**. Si la identidad del evento es desconocida o no coincide, responde 409 sin cancelar. Una cita ajena o inexistente responde 404; una solicitud vencida o una cita fuera de plazo responde 409. No se envían notificaciones.

La migración `015_schedule_retiros_meet.sql` y `app/retiros_meet.py` conectan esa cola con `worker_meet.py`. El worker coordina creación y retiro mediante un bloqueo por cita, revalida el estado y realiza las llamadas a Google sin mantener transacciones abiertas. Los retiros creados por cancelación o por fallo de preparación quedan marcados como inciertos y se reintentan con espera creciente, de un minuto hasta una hora; permanecen `pendiente` incluso si Google indica ausencia o confirma un borrado, porque una creación anterior incierta podría completarse después. **Todavía no existe un procedimiento automático para cerrar esa incertidumbre.** El paciente y la especialista pueden consultar `GET /api/agenda/citas/{id_cita}/retiro-meet` para ver estado, intentos, última salida y si requiere verificación, sin recibir el enlace ni el ID de Google.

Antes de desplegar, detener todos los workers anteriores y esperar a que terminen sus llamadas: una versión antigua no comparte este bloqueo. La verificación integrada real de reagenda se ejecutó en PostgreSQL desechable. Las estructuras de 011–018 están presentes en el volumen local; el esquema se comprobó de solo lectura y no se repitieron los scripts.

```text
GET /api/agenda/acceso-virtual?zona_horaria=America/Mexico_City
GET /api/agenda/citas/{id_cita}/conferencia
```

El acceso virtual lista las citas virtuales **confirmadas y no finalizadas** del paciente para que elija una; sin citas devuelve una lista vacía. La consulta de conferencia revalida propiedad, modalidad, estado y vigencia. Antes de confirmar responde 409 y no inventa un enlace.

### Worker de Meet

El worker debe ejecutarse en un proceso separado (no dentro de Uvicorn) y requiere la migración 015 para procesar también retiros. Desde `backend/schedule_service`:

```powershell
..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json"
..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json" --una-vez
```

También se puede configurar `GOOGLE_MEET_TOKEN` con la ruta privada. El worker toma lotes con `FOR UPDATE SKIP LOCKED`, usa un lease corto, llama a Google fuera de la transacción y confirma, reintenta o cancela según el resultado. Nunca comparte tokens ni crea una segunda conferencia con otro UUID. Ver [GOOGLE_MEET.md](GOOGLE_MEET.md).

El 06-11-2026 se verificó una reserva virtual real de extremo a extremo en el volumen local: la cita pasó de `preparando` a `confirmada`, Google devolvió un único evento, el acceso virtual incluyó la cita y el bloque dejó de ofrecerse. La cita sintética y su evento se conservan.

## Pruebas aisladas

Instalar también las dependencias de desarrollo con `..\.venv\Scripts\python.exe -m pip install -r ..\requirements-dev.txt` para disponer de `httpx`. Desde `backend/schedule_service`:

```powershell
..\.venv\Scripts\python.exe -m unittest discover -s test -t . -v
```

Estas pruebas HTTP simulan las bases de datos y no modifican datos reales ni llaman a Google.
`test_zonas` y `test_repeticiones` prueban utilidades que ahora usa el registro de franjas. `test_franjas` comprueba el contrato HTTP, modalidades, límites y fallos. `test_horarios` comprueba identidad, zona de presentación, límites y fallos. `test_citas` cubre reserva, preparación virtual, propiedad y acceso. `test_meet_queue` cubre confirmación, reintentos, expiración y liberación con un cliente simulado. `test_patient_provisioning` cubre el comando de vinculación sin bases reales.

Para la integración real se requiere Docker y las dependencias de ambos archivos de requisitos. Ejecutar en un proceso separado:

```powershell
..\.venv\Scripts\python.exe -m unittest -v test.test_postgres_isolated
```

La prueba crea un contenedor PostgreSQL y bases sintéticas propios; verifica migraciones e inicialización hasta 019/22, incluyendo consenso, vencimientos, cambios multi-cita y pagos; elimina exclusivamente ese contenedor y sus volúmenes anónimos al terminar. Por defecto no utiliza el volumen de NURA ni llama a Google. La integración aislada y la suite de agenda pasan; se mantiene una advertencia deprecada de Starlette/httpx. La reagenda real es opt-in con `NURA_GOOGLE_REAL_TEST_TOKEN`; procedimiento y límites están en [GOOGLE_MEET.md](GOOGLE_MEET.md). No definir esa variable en CI ni en la suite rutinaria.

Para el cliente, desde la raíz ejecutar `npm --prefix frontend run test:agenda`, `npm --prefix frontend run build` y `npm --prefix frontend run lint`; desde `backend`, `.venv/Scripts/python.exe smoke_test.py` en Windows. Las pruebas automáticas no sustituyen la revisión de navegación y estados en navegador con cuentas persistentes; esta última sigue pendiente y no requiere crear eventos Google reales.

## Seguimiento de Meet en Agenda profesional

Aplicar una vez `020_schedule_meet_fallido.sql` en la base de Agenda después de la 019. La instalación nueva usa `docker-init/23-schedule_meet_fallido.sql`. El worker marca los fallos que llevan a cancelar la preparación. La lista profesional incluye esas citas para revisión y mantiene ocultas las cancelaciones normales. Las cancelaciones anteriores no tienen un motivo retroactivo. La especialista asignada puede solicitar el enlace de una cita virtual confirmada por la misma ruta protegida que usa la paciente.
