# Servicio de agenda (etapa inicial)

Servicio FastAPI independiente; no está integrado en la API principal. El frontend puede consumirlo directamente con `VITE_AGENDA_URL` y un JWT persistente compartido. El esquema anterior de `schedule_db` está en `docker-init/04-schedule_db.sql`; `08-schedule_franjas.sql` añade disponibilidad por fecha y `10-citas_reserva.sql` las reservas y la preparación virtual. Hay endpoints de salud, disponibilidad anterior, excepciones, franjas por fecha con zona IANA y repetición, consulta de bloques libres, reserva/consulta de citas propias y acceso virtual. Las citas virtuales se preparan con una cola persistente que llama a Google Meet. El informe de cierre de la etapa 1 está en [REPORT.md](REPORT.md).

## Configuración local

Desde `backend/schedule_service`, instalar las dependencias con `..\.venv\Scripts\python.exe -m pip install -r requirements.txt`. Copiar `.env.example` a `.env` sin subirlo a Git. Configurar la conexión a PostgreSQL, `DB_NAME` para agenda, `AUTH_DB_NAME` para autenticación y `PATIENTS_DB_NAME` para pacientes. Las tres bases deben estar en el mismo servidor con el usuario configurado; este debe poder consultar `usuario` y `especialistas` en autenticación y `paciente` en pacientes.

Configurar `JWT_SECRET` con el mismo valor privado y estable de la API principal. Una clave efímera generada por la API principal no es compartida automáticamente. Si falta la clave, los endpoints protegidos responden 503; no se aceptan tokens de modo demo, cuyas identidades no son persistentes.

La autenticación requiere el esquema de `backend/migrations/004_especialistas_admin.sql`. Las citas requieren, además, `005_schedule_franjas.sql`, `006_patient_usuario_unico.sql` y `007_citas_reserva.sql`; las dos últimas también tienen equivalentes para instalación nueva (`docker-init/09-patient_usuario_unico.sql` y `10-citas_reserva.sql`). Revisar y probar cada migración antes de aplicarla a una base existente; no borrar el volumen. Una base sin las tablas requeridas provoca respuesta 503, no acceso alternativo. Las migraciones 005–007 se aplicaron al volumen local el 06-11-2026 tras respaldarlo; otros entornos requieren su propia revisión y respaldo.

Desde `backend/schedule_service`, con el entorno y variables configurados:

```powershell
..\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001
```

## Acceso y limitaciones

La etapa 2A añade CORS limitado a `FRONTEND_ORIGIN` (por defecto `http://localhost:5173`) para `GET`, `POST` y `PUT` con `Authorization` y `Content-Type`. `frontend/.env.example` contiene `VITE_AGENDA_URL=http://localhost:8001`; mantener el servicio de agenda y la API principal activos por separado. El modo `AUTH_MODE=demo` de la API principal no proporciona identidades persistentes para agenda.

`GET /api/agenda/especialistas` requiere un paciente persistente vinculado y devuelve todas las especialistas activas con `id_especialista`, `nombre` y `especialidad` (rol). No ofrece datos de administración ni supone un máximo de dos profesionales. El listado y detalle propios de citas de una especialista incluyen `nombre_paciente` obtenido de la cuenta vinculada; los pacientes nunca reciben este campo y no se exponen datos clínicos. Los registros sin vínculo vigente pueden mostrar nombre nulo.

El frontend solicita hasta 100 citas recientes, incluidas anteriores. No es un historial clínico completo ni una prueba de asistencia, y aún no hay paginación. El paciente obtiene Meet solo al elegir una cita virtual confirmada y solicitar `/conferencia`; el worker debe estar en marcha para prepararla. Cancelar, reagendar, confirmar/rechazar y eliminar franjas todavía no tienen API operativa.

`POST /api/agenda/disponibilidad` y `GET /api/agenda/disponibilidad/{id_especialista}` requieren un JWT persistente válido y un registro de especialista activo en `auth_db`. El identificador del especialista se obtiene de la base, no se deduce del identificador del usuario; el identificador suministrado debe coincidir. Por ahora solo se permite a cada especialista consultar y modificar su propia disponibilidad. La consulta de horarios por pacientes usa la identidad de la sesión y se describe más abajo.

`POST /api/agenda/excepciones` registra una excepción para la especialista autenticada; no acepta un identificador de especialista. `GET /api/agenda/excepciones` lista únicamente sus propias excepciones. Para bloquear un día enviar `fecha` y `disponible: false`, sin horas; para un horario especial enviar `disponible: true` y `hora_inicio` y `hora_fin` locales, sin zona horaria y en orden. `motivo` es opcional (hasta 255 caracteres). La restricción existente permite una excepción por especialista y fecha; una segunda solicitud responde 409, sin reemplazar la anterior.

Estas rutas solo registran y consultan excepciones: todavía no calculan horarios efectivos ni comprueban conflictos con disponibilidades o citas existentes. Esa interacción y su zona horaria deben definirse antes de usar las excepciones para reservar. Por ahora no hay operaciones para editar o eliminar excepciones.

La dependencia interna `patient_identity` valida el JWT persistente, confirma el rol en autenticación y busca exactamente un registro de `paciente` vinculado por `id_usuario`. Si falta o hay duplicados, devuelve 409; si no se puede consultar la base, 503. Protege horarios, reservas y acceso virtual, pero no crea ni modifica registros de paciente. El registro actual de cuentas no crea este vínculo: use el comando explícito de vinculación descrito más abajo.

El servicio protege las reservas simultáneas con exclusiones de PostgreSQL por especialista y por paciente, además de bloqueos de la API. La existencia del JWT y la autorización no equivalen a preparación para producción.

## Vinculación explícita de pacientes

Con la migración 006 aplicada en `patients_db`, desde `backend/schedule_service` y con `.env` configurado:

```powershell
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8 --aplicar
```

Sin `--aplicar` solo diagnostica. Con `--aplicar` crea el vínculo solo si no existe; si ya hay uno, no lo modifica. Ante duplicados se detiene sin elegir ni borrar registros. La cuenta debe existir y tener rol `Paciente`; los datos deben caber en el esquema sin truncarse. El comando usa un bloqueo de la cuenta y exige la restricción de unicidad antes de escribir.

## Franjas por fecha y repetición

Requieren la tabla nueva de `backend/migrations/005_schedule_franjas.sql`, aplicada **una sola vez en la base de agenda**, no en `auth_db`. La migración crea una tabla con modalidades y datos de consultorio y la extensión `btree_gist` (requiere permisos para ello); no convierte ni elimina tablas anteriores. Para instalaciones nuevas el equivalente es `docker-init/08-schedule_franjas.sql`. Se aplicó al volumen local tras respaldarlo; en otros entornos, respaldar y comprobar el destino antes de aplicarla.

`POST /api/agenda/franjas` identifica a la especialista desde su sesión. Ejemplo para una fecha con dos franjas, una mixta y otra virtual:

```json
{
  "tipo": "fecha",
  "fecha": "2030-01-07",
  "zona_horaria": "America/Mexico_City",
  "franjas": [
    {"hora_inicio": "09:00", "hora_fin": "13:00", "duracion_minutos": 60,
     "modalidades": ["presencial", "virtual"],
     "ubicacion": "Consultorio 3", "direccion": "Calle Salud 12"},
    {"hora_inicio": "15:00", "hora_fin": "18:00", "duracion_minutos": 60,
     "modalidades": ["virtual"]}
  ]
}
```

`modalidades` es opcional al crear: si se omite, la franja queda sin configurar y no se ofrece para reservar. Si incluye `presencial`, `ubicacion` y `direccion` son obligatorias; si es solo `virtual`, no se admiten ubicación ni dirección.

Para repetir, sustituir `tipo` y `fecha` por `"tipo": "repeticion"`, `"fecha_inicio": "2030-01-07"`, `"fecha_fin": "2030-02-04"` y `"dias_semana": [1, 3]` (lunes y miércoles). Las fechas de inicio y fin son inclusivas. Cada franja válida se materializa por fecha, con un `grupo_id` generado para la solicitud de repetición.

Límites técnicos iniciales: hasta 366 días inclusivos, 32 franjas de entrada y 1.000 candidatos por solicitud. No son reglas de anticipación de citas. La duración debe ser positiva y caber en la franja; las franjas son del mismo día local. Se rechazan horas ambiguas, inexistentes y franjas que atraviesan un cambio de horario.

Una solicitud estructuralmente válida responde **200**, incluso si algunos o todos los candidatos se rechazan. Devuelve `grupo_id`, contadores `guardadas`/`rechazadas` y `resultados` por fecha y franja, con `id_franja` o un código `error`:

- `hora_inexistente`, `hora_ambigua`, `cambio_horario` o `fecha_fuera_rango`: esa fecha no puede representar la franja solicitada inequívocamente.
- `franja_solapada`: hay una franja del mismo especialista que se cruza en UTC, incluso dentro de la misma solicitud. Las franjas adyacentes sí se permiten: intervalos `[inicio, fin)`.
- `modelo_anterior_requiere_revision`: esa fecha tiene disponibilidad anterior o una excepción sin política de conversión acordada; se preservan los datos sin adivinar su zona.

Las candidatas se procesan por fecha, hora inicial y final; ante solapamientos internos se conserva la primera válida en ese orden. Las fechas y franjas válidas se confirman juntas; un fallo inesperado de base o de commit revierte la solicitud completa y responde **503**, sin declarar éxitos. Una entrada inválida o fuera de los límites responde **422**.

`GET /api/agenda/franjas?fecha_inicio=2030-01-01&fecha_fin=2030-01-31` consulta únicamente las franjas de la especialista autenticada. Incluye fecha/hora local, zona, instantes UTC, grupo, modalidades y datos de consultorio. Aún no resta citas ocupadas ni es una ruta de horarios reservables.

`PUT /api/agenda/franjas/{id_franja}` fija o corrige modalidades y datos de consultorio de una franja propia. Si la franja no existe responde 404, si es ajena 403 y si tiene citas vigentes que se cruzan responde 409 sin modificar nada. La validación de modalidades es la misma que al crearlas. Los escritores de disponibilidad de la API se serializan por especialista y PostgreSQL impide solapamientos entre franjas nuevas con una restricción de exclusión. Las rutas anteriores rechazan con **409** las fechas que ya contienen franjas nuevas; no mezclar ambos modelos manualmente.

## Consulta de horarios para pacientes

```text
GET /api/agenda/horarios?id_especialista=31&fecha_inicio=2030-01-07&fecha_fin=2030-01-07&zona_horaria=America/Cancun
Authorization: Bearer <token persistente del paciente>
```

La especialista debe existir y estar activa; de lo contrario responde **404**. El paciente debe tener un único vínculo válido en `patients_db`. No se admite seleccionar a otro paciente: se utiliza la identidad de la sesión. No hace falta una migración adicional, pero la 005 sí debe estar aplicada en la base de agenda.

La consulta divide las franjas nuevas en bloques de `duracion_minutos`, anclados a su inicio, y descarta sobrantes. Excluye los bloques con inicio pasado y los que se cruzan con citas pendientes, confirmadas o completadas de esa especialista **o del propio paciente**, incluso con otra especialista. Las citas canceladas no bloquean. Los intervalos son `[inicio, fin)`: una cita que termina al comenzar un bloque no lo ocupa.

Las fechas son del calendario del paciente en `zona_horaria`; se incluyen bloques que **comienzan** en esas fechas, aunque su final sea el día siguiente en esa zona. La respuesta contiene `id_especialista`, `zona_horaria` y `horarios`, cada uno con `id_franja`, `duracion_minutos`, `modalidades`, `ubicacion`, `direccion`, `inicio_utc`, `fin_utc`, `inicio_local` y `fin_local` (estos últimos con desplazamiento explícito). Solo se ofrecen franjas con modalidades configuradas. No se exponen datos, identificadores ni motivos de las citas que bloquean un horario.

Se permiten hasta **31 días inclusivos** y **5.000 horarios** por consulta. Un período inválido, una zona inválida, límites de fecha locales ambiguos/inexistentes o exceder el máximo responden **422**; no se trunca silenciosamente la lista. Un día sin franjas nuevas produce una lista vacía. Las fechas mezcladas con disponibilidad o excepciones anteriores no se publican; se requiere resolver su conversión antes de ofrecerlas. Fallos de consulta o migración ausente responden **503**, sin fallback demo.

La consulta no modifica datos ni bloquea el horario mostrado. Su disponibilidad es una fotografía: la futura creación de citas tendrá que revalidarla y protegerse frente a reservas simultáneas. Los plazos de 3 y 6 horas acordados para reagenda no se aplican aquí a nuevas reservas por suposición.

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

`inicio_utc` debe ser un instante con desplazamiento explícito y coincidir con el inicio de un bloque publicado por `GET /api/agenda/horarios`. La API comprueba especialista activa, franja configurada, modalidad habilitada y ausencia de conflicto; la garantía final es la exclusión de PostgreSQL por especialista y por paciente, también frente a escrituras SQL directas. Un horario no disponible o ya ocupado responde **409**; identidad ausente 401, rol incorrecto 403, vínculo ausente/duplicado 409, especialista inexistente o inactiva 404 y fallo de base 503.

Una reserva **presencial** queda `confirmada` y toma ubicación y dirección de la franja. Una reserva **virtual** queda `preparando`, retiene el horario y no devuelve enlace todavía; un worker persistente la confirma únicamente cuando Google entrega un Meet válido. Si no lo consigue en diez minutos, libera el horario y conserva la identidad del evento para recuperación.

```text
GET /api/agenda/citas?zona_horaria=America/Mexico_City
GET /api/agenda/citas/{id_cita}?zona_horaria=America/Mexico_City
```

Pacientes y especialistas consultan solo sus propias citas; un identificador ajeno responde 404. La respuesta incluye estado, modalidad, ubicación/dirección, instantes UTC y horas locales, `id_franja` y `conferencia_lista`, pero nunca el enlace.

```text
GET /api/agenda/acceso-virtual?zona_horaria=America/Mexico_City
GET /api/agenda/citas/{id_cita}/conferencia
```

El acceso virtual lista las citas virtuales **confirmadas y no finalizadas** del paciente para que elija una; sin citas devuelve una lista vacía. La consulta de conferencia revalida propiedad, modalidad, estado y vigencia. Antes de confirmar responde 409 y no inventa un enlace.

### Worker de Meet

El worker debe ejecutarse en un proceso separado (no dentro de Uvicorn). Desde `backend/schedule_service`:

```powershell
..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json"
..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json" --una-vez
```

También se puede configurar `GOOGLE_MEET_TOKEN` con la ruta privada. El worker toma lotes con `FOR UPDATE SKIP LOCKED`, usa un lease corto, llama a Google fuera de la transacción y confirma, reintenta o cancela según el resultado. Nunca comparte tokens ni crea una segunda conferencia con otro UUID. Ver [GOOGLE_MEET.md](GOOGLE_MEET.md).

El 06-11-2026 se verificó una reserva virtual real de extremo a extremo en el volumen local: la cita pasó de `preparando` a `confirmada`, Google devolvió un único evento, el acceso virtual incluyó la cita y el bloque dejó de ofrecerse. La cita sintética y su evento se conservan.

## Pruebas aisladas

Instalar también las dependencias de desarrollo con `..\.venv\Scripts\python.exe -m pip install -r ..\requirements-dev.txt` para disponer de `httpx`. Desde `backend/schedule_service`:

```powershell
..\.venv\Scripts\python.exe -m unittest -v test_security test_patient_identity test_patient_provisioning test_excepciones test_zonas test_repeticiones test_franjas test_horarios test_citas test_meet_queue test_google_calendar_auth test_google_meet
```

Estas pruebas HTTP simulan las bases de datos y no modifican datos reales ni llaman a Google.
`test_zonas` y `test_repeticiones` prueban utilidades que ahora usa el registro de franjas. `test_franjas` comprueba el contrato HTTP, modalidades, límites y fallos. `test_horarios` comprueba identidad, zona de presentación, límites y fallos. `test_citas` cubre reserva, preparación virtual, propiedad y acceso. `test_meet_queue` cubre confirmación, reintentos, expiración y liberación con un cliente simulado. `test_patient_provisioning` cubre el comando de vinculación sin bases reales.

Para la integración real se requiere Docker y las dependencias de ambos archivos de requisitos. Ejecutar en un proceso separado:

```powershell
..\.venv\Scripts\python.exe -m unittest -v test_postgres_isolated
```

La prueba crea un contenedor PostgreSQL y bases sintéticas propios, prueba las migraciones 004–007, las inicializaciones de franjas, pacientes y citas, el rechazo no destructivo de migraciones con datos incompatibles, persistencia, resultados parciales, fallos, solicitudes simultáneas, reservas, propiedad, preparación/expiración de Meet con cliente simulado y exclusiones frente a SQL directo; elimina exclusivamente ese contenedor y sus volúmenes anónimos al terminar. No utiliza el volumen de NURA ni llama a Google.

Para el cliente, desde la raíz ejecutar `npm --prefix frontend run test:agenda`, `npm --prefix frontend run build` y `npm --prefix frontend run lint`; desde `backend`, `.venv/Scripts/python.exe smoke_test.py` en Windows. Las pruebas automáticas no sustituyen la revisión de navegación y estados en navegador con cuentas persistentes; esta última sigue pendiente y no requiere crear eventos Google reales.
