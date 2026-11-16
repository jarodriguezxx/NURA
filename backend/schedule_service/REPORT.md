# Reporte de la etapa 1 — Microservicio de agenda y citas

- **Proyecto:** NURA
- **Componente:** `backend/schedule_service` (servicio independiente de agenda)
- **Rama:** `feature/backend-citas`
- **Fecha del reporte:** 7 de noviembre de 2026
- **Estado:** etapa 1 implementada, migrada al volumen local y verificada. Cambios **sin commitear**. No es un despliegue de producción.

---

## 1. Resumen ejecutivo

Se construyó un microservicio backend independiente en Python/FastAPI para administrar la disponibilidad de las especialistas y permitir que los pacientes consulten horarios y reserven citas, con identidad persistente, zonas horarias dinámicas, protección real contra reservas dobles y generación automática de conferencias de Google Meet para citas virtuales.

Resultados principales:

| Indicador | Resultado |
|---|---|
| Pruebas automatizadas | **108**, incluyendo PostgreSQL aislado, migraciones, concurrencia y fallos |
| Ronda manual por API | **33/33 casos PASS** |
| Reservas virtuales reales verificadas | **2** (cita 1 conservada; cita 7 de la ronda, evento retirado) |
| Migraciones aplicadas al volumen local | **005, 006 y 007**, con respaldo previo |
| Cambios de frontend | **Ninguno** |
| Etapa 2 (cancelación/reagenda) | **No incluida** |

La etapa 1 queda funcional para el alcance acordado. Antes de integrar o publicar quedan acciones de cierre: revisar el diff, resolver la credencial embebida en `docker-compose.yaml` y decidir el destino de los datos sintéticos conservados.

---

## 2. Alcance

### Incluido

- Identidad persistente de especialistas y pacientes mediante JWT verificado en servidor.
- Resolución de identidad contra las bases, sin confiar en identificadores enviados por el cliente.
- Vinculación explícita y única de pacientes mediante comando local.
- Disponibilidad por fecha concreta, varios intervalos por día y repetición por días de semana.
- Validación de zona IANA, horas ambiguas/inexistentes y cambios de horario.
- Modalidades por franja: presencial, virtual o ambas; datos de consultorio para presencial.
- Consulta de bloques libres con descuento de citas ocupadas y protección por especialista y paciente.
- Reserva y consulta de citas propias.
- Preparación virtual con cola persistente, reintentos, expiración y generación real de Google Meet.
- Acceso virtual estable autenticado para el paciente.
- Migraciones para volúmenes existentes e inicialización para instalaciones nuevas.
- Pruebas unitarias, HTTP, PostgreSQL aislado, smoke test y verificación manual.

### Fuera de alcance (etapa 2 o posterior)

- Cancelación de citas.
- Reagendamiento y solicitudes de cambio.
- Flujo de aprobación de reservas.
- Edición y eliminación de excepciones.
- Notificaciones, recordatorios y correo.
- Integración con el frontend.
- Endurecimiento para producción (rate limiting, auditoría, rotación de secretos, observabilidad completa).
- Conversión automática del modelo anterior de disponibilidad.

---

## 3. Arquitectura

### 3.1 Componentes

```text
Frontend (sin cambios en esta etapa)
        │  (futuro)
        ▼
API principal / autenticación  ── JWT persistente (HS256, JWT_SECRET compartido)
        │
        ▼
schedule_service (FastAPI, 127.0.0.1:8001)
        ├── auth_db      → usuario, especialistas
        ├── patients_db  → paciente
        └── schedule_db  → disponibilidad, franjas, excepciones, citas
        │
        ▼
Google Calendar / Meet  ← worker_meet.py (OAuth, proceso separado)
```

### 3.2 Flujo de una petición protegida

1. El cliente envía `Authorization: Bearer <JWT>`.
2. El servicio valida firma, expiración, `sub` y `rol` con `JWT_SECRET`.
3. Resuelve la identidad real en `auth_db` (y `patients_db` si es paciente).
4. Comprueba propiedad del recurso; nunca acepta un `id_paciente` o `id_especialista` como prueba de identidad.
5. Ejecuta la operación en `schedule_db`.
6. Para reservas, PostgreSQL decide la carrera mediante restricciones de exclusión.

### 3.3 Procesos

| Proceso | Función | Comando |
|---|---|---|
| API | Endpoints REST | `uvicorn app.main:app --port 8001` |
| Worker Meet | Procesa la cola de citas virtuales | `python worker_meet.py` |
| Comandos locales | Vinculación y autorización Google | `vincular_paciente.py`, `autorizar_google.py` |

El worker debe ejecutarse **fuera** de Uvicorn: no mantiene transacciones abiertas durante las llamadas a Google.

---

## 4. Cambios realizados en el proyecto

### 4.1 Archivos nuevos

| Área | Archivo | Propósito |
|---|---|---|
| Franjas | `app/franjas.py` | Registro por fecha/repetición, consulta y `PUT` de modalidades |
| Horarios | `app/horarios.py` | Bloques libres para pacientes |
| Citas | `app/citas.py` | Reserva, listado, detalle, acceso virtual y conferencia |
| Cola Meet | `app/meet_queue.py` | Reclamo, lease, confirmación, reintento y liberación |
| Google Meet | `app/google_meet.py` | Cliente de eventos/conferencias con UUID estable |
| OAuth Google | `app/google_calendar_auth.py` | Autorización y verificación de token |
| Identidad | `app/security.py` | Validación JWT y resolución de paciente/especialista |
| Zonas | `app/zonas.py` | Validación IANA y conversión local↔UTC |
| Repetición | `app/repeticiones.py` | Generación de candidatos por fecha |
| Provisión | `app/patient_provisioning.py` | Lógica del vínculo único de paciente |
| Esquemas | `app/schemas/cita.py`, `franja.py`, `excepcion.py` | Contratos Pydantic |
| CLI | `worker_meet.py` | Worker de la cola Meet |
| CLI | `vincular_paciente.py` | Diagnóstico y creación explícita del vínculo |
| CLI | `autorizar_google.py` | Consentimiento OAuth y comprobación del token |
| CLI de prueba | `test/probar_google_meet.py` | Prueba técnica controlada de Meet |
| Migraciones | `backend/migrations/005_schedule_franjas.sql` | Tabla de franjas |
| Migraciones | `backend/migrations/006_patient_usuario_unico.sql` | Unicidad del vínculo de paciente |
| Migraciones | `backend/migrations/007_citas_reserva.sql` | Reservas, estados y exclusiones |
| Instalación nueva | `docker-init/08-schedule_franjas.sql` | Equivalente a 005 |
| Instalación nueva | `docker-init/09-patient_usuario_unico.sql` | Equivalente a 006 |
| Instalación nueva | `docker-init/10-citas_reserva.sql` | Equivalente a 007 |
| Pruebas | `test/test_*.py` | Contratos, identidad, zonas, citas, Meet |
| Pruebas PostgreSQL | `test/test_postgres_isolated.py` y `test/pruebas_*_postgres.py` | Migraciones, concurrencia y SQL directo |
| Documentación | `README.md`, `REQUIREMENTS.md`, `TASKS.md`, `MEMORY.md`, `GOOGLE_MEET.md`, `REPORT.md` | Contrato, requisitos, seguimiento y operación |

### 4.2 Archivos modificados

| Archivo | Cambio |
|---|---|
| `app/database.py` | Motores y sesiones separados para `schedule_db`, `auth_db` y `patients_db`; URL construida con `URL.create` |
| `app/main.py` | Inclusión de routers; identidad obligatoria en disponibilidad y excepciones |
| `requirements.txt` | `PyJWT`, `tzdata`, `google-auth[requests]`, `google-auth-oauthlib` |
| `.env.example` | Variables de las tres bases, `JWT_SECRET` y `GOOGLE_MEET_TOKEN` |
| `MEMORY.md` de microservicios | Estado y decisiones del proyecto |

### 4.3 Cambios locales ajenos a esta etapa

`AGENTS.md` y `docker-compose.yaml` tienen modificaciones del usuario. **No forman parte del código de la etapa 1** y no deben atribuirse a este trabajo. En particular, `docker-compose.yaml` contiene una contraseña real en texto plano como valor por defecto; debe corregirse o excluirse antes de cualquier commit.

---

## 5. Modelo de datos

### 5.1 `franja_disponibilidad` (migración 005)

| Columna | Tipo | Nota |
|---|---|---|
| `id_franja` | bigint identity | PK |
| `id_especialista` | integer | > 0 |
| `fecha` | date | Fecha local de la franja |
| `hora_inicio`, `hora_fin` | time | Hora local; fin > inicio |
| `zona_horaria` | varchar(100) | IANA explícita |
| `inicio_utc`, `fin_utc` | timestamptz | Instantes inequívocos |
| `duracion_minutos` | integer | > 0 y debe caber en la franja |
| `grupo_id` | uuid | Identifica una repetición; nulo en fecha suelta |
| `modalidades` | text[] | `presencial`, `virtual` o ambas; nulo = no ofertable |
| `ubicacion`, `direccion` | varchar | Obligatorias solo si incluye presencial |

Restricciones destacadas:

- `chk_franja_modalidades`: solo valores permitidos y entre 1 y 2 elementos.
- `chk_franja_presencial`: presencial exige ubicación y dirección no vacías; solo virtual no las admite.
- `ex_franja_especialista_sin_traslape`: exclusión GiST por especialista e intervalo `[inicio_utc, fin_utc)`.
- Índice `idx_franja_especialista_fecha`.

### 5.2 `cita` (migración 007)

Columnas añadidas: `id_franja`, `direccion`, `operacion_meet`, `evento_meet`, `intentos_meet`, `preparando_desde`, `meet_lease_hasta`.

Estados permitidos: `preparando`, `pendiente`, `confirmada`, `cancelada`, `completada`.

Reglas:

- `chk_modalidad_cita`: presencial exige ubicación y dirección; virtual confirmada exige enlace; `preparando` y `cancelada` pueden no tenerlo.
- `chk_preparacion_virtual`: `preparando` implica virtual, `operacion_meet` y `preparando_desde`; otros estados no conservan datos de preparación.
- `ex_cita_especialista_sin_traslape` y `ex_cita_paciente_sin_traslape`: exclusiones GiST por intervalo `[inicio, fin)` **solo para citas no canceladas**. Son la garantía real frente a concurrencia y SQL directo.
- `intentos_meet >= 0`; índices por franja y por preparación.

### 5.3 `paciente` (migración 006)

- `uq_paciente_usuario UNIQUE (id_usuario)`.
- La migración se detiene si existen duplicados; no elige, combina ni borra registros.

### 5.4 Modelo anterior preservado

`disponibilidad` y `excepcion_disponibilidad` se conservan sin conversión. Las fechas con datos del modelo anterior no se publican como oferta nueva (`modelo_anterior_requiere_revision`) y las rutas antiguas rechazan fechas con franjas nuevas. No se asignan zonas ni precedencias por suposición.

---

## 6. API implementada

### 6.1 Endpoints

| Método | Ruta | Identidad | Función |
|---|---|---|---|
| `GET` | `/health` | Pública | Estado del servicio |
| `GET` | `/health/db` | Pública | Comprobación de base |
| `POST` | `/api/agenda/franjas` | Especialista | Registrar por fecha o repetición |
| `GET` | `/api/agenda/franjas` | Especialista | Consultar franjas propias |
| `PUT` | `/api/agenda/franjas/{id_franja}` | Especialista | Fijar/corregir modalidades y consultorio |
| `GET` | `/api/agenda/horarios` | Paciente | Bloques libres de una especialista |
| `POST` | `/api/agenda/citas` | Paciente | Reservar un bloque |
| `GET` | `/api/agenda/citas` | Paciente/Especialista | Listar citas propias |
| `GET` | `/api/agenda/citas/{id_cita}` | Paciente/Especialista | Detalle de cita propia |
| `GET` | `/api/agenda/acceso-virtual` | Paciente | Citas virtuales confirmadas no finalizadas |
| `GET` | `/api/agenda/citas/{id_cita}/conferencia` | Paciente | Enlace Meet tras revalidar |
| `POST` | `/api/agenda/disponibilidad` | Especialista | Modelo anterior (preservado) |
| `GET` | `/api/agenda/disponibilidad/{id_especialista}` | Especialista | Consulta del modelo anterior |
| `POST` | `/api/agenda/excepciones` | Especialista | Registrar excepción |
| `GET` | `/api/agenda/excepciones` | Especialista | Listar excepciones propias |

### 6.2 Ejemplo — franjas por fecha

```json
{
  "tipo": "fecha",
  "fecha": "2026-11-16",
  "zona_horaria": "America/Mexico_City",
  "franjas": [
    {"hora_inicio": "10:00", "hora_fin": "11:00", "duracion_minutos": 60,
     "modalidades": ["presencial", "virtual"],
     "ubicacion": "Consultorio 1", "direccion": "Av. Reforma 100, CDMX"},
    {"hora_inicio": "15:00", "hora_fin": "16:00", "duracion_minutos": 60,
     "modalidades": ["virtual"]}
  ]
}
```

Respuesta (200):

```json
{
  "grupo_id": null,
  "guardadas": 2,
  "rechazadas": 0,
  "resultados": [
    {"fecha": "2026-11-16", "hora_inicio": "10:00:00", "hora_fin": "11:00:00",
     "id_franja": 2, "error": null},
    {"fecha": "2026-11-16", "hora_inicio": "15:00:00", "hora_fin": "16:00:00",
     "id_franja": 3, "error": null}
  ]
}
```

La repetición usa `"tipo": "repeticion"`, `fecha_inicio`, `fecha_fin` (inclusivas) y `dias_semana` (1 = lunes … 7 = domingo). Cada fecha válida se materializa por separado con un `grupo_id` común.

Códigos de rechazo por candidato: `hora_inexistente`, `hora_ambigua`, `cambio_horario`, `fecha_fuera_rango`, `franja_solapada`, `modelo_anterior_requiere_revision`.

### 6.3 Ejemplo — horarios

```text
GET /api/agenda/horarios?id_especialista=5&fecha_inicio=2026-11-16
    &fecha_fin=2026-11-16&zona_horaria=America/Mexico_City
```

Devuelve `id_franja`, `duracion_minutos`, `modalidades`, `ubicacion`, `direccion`, `inicio_utc`, `fin_utc`, `inicio_local` y `fin_local`. No expone citas que bloquean.

### 6.4 Ejemplo — reserva

```json
{
  "id_especialista": 5,
  "inicio_utc": "2026-11-16T16:00:00Z",
  "modalidad": "presencial",
  "zona_horaria": "America/Mexico_City"
}
```

- Presencial: responde **201** con `estado: "confirmada"`, ubicación y dirección.
- Virtual: responde **201** con `estado: "preparando"` y `conferencia_lista: false`.
- El enlace nunca se incluye en listados ni detalles; solo en `/conferencia`.

### 6.5 Códigos de error

| Código | Uso |
|---|---|
| 200 / 201 | Operación correcta |
| 401 | JWT ausente, inválido o expirado |
| 403 | Rol incorrecto o recurso de otra persona |
| 404 | Recurso inexistente o ajeno (sin revelar datos) |
| 409 | Conflicto: vínculo, disponibilidad, modalidad, preparación o cita vigente |
| 422 | Contrato inválido, zona IANA inválida o límite excedido |
| 503 | Fallo de base, configuración ausente o migración no aplicada |

---

## 7. Decisiones de diseño y su justificación

| Decisión | Porqué |
|---|---|
| Servicio independiente | Aísla la agenda y permite migrar a PostgreSQL/otros despliegues sin acoplar la API principal ni el frontend |
| Resolver identidad en base, nunca confiar en IDs | Evita suplantación cambiando `id_paciente` o `id_especialista` en la petición |
| JWT con `JWT_SECRET` compartido y validación de `exp`, `sub` y `rol` | Mantiene compatibilidad con la autenticación existente y falla de forma cerrada |
| Vínculo de paciente explícito y único | Evita crear o elegir pacientes automáticamente y protege contra duplicados concurrentes |
| Comando de vinculación con dry-run y `--aplicar` | Una escritura sensible requiere revisión humana y es auditable |
| Zona IANA explícita por solicitud | Evita depender de la zona del servidor y hace reproducibles las conversiones |
| Rechazar horas ambiguas/inexistentes y franjas que cruzan DST | No se puede garantizar un instante inequívoco; es preferible fallar que adivinar |
| Materializar cada fecha de una repetición | Consultas y reservas simples, sin expandir reglas en tiempo de lectura; el `grupo_id` conserva la trazabilidad |
| Resultados parciales con `200` + contadores | Una repetición puede tener fechas válidas y conflictivas; se guardan las válidas y se informan las rechazadas |
| Modalidades por franja | La especialista decide cómo atiende; el paciente solo elige entre lo habilitado |
| Presencial exige ubicación y dirección | Evita citas presenciales sin lugar de atención |
| Bloques anclados al inicio y `[inicio, fin)` | Evita solapamientos por redondeo y permite citas contiguas sin conflicto |
| Excluir inicios pasados y sobrantes | No se ofertan bloques inutilizables ni fragmentos incompletos |
| Ocupar `pendiente`, `confirmada`, `completada` y `preparando` | Refleja todos los estados que retienen el horario; `cancelada` lo libera |
| Exclusiones GiST + bloqueos de API | La comprobación previa sola no basta: PostgreSQL garantiza la ausencia de traslapes incluso con SQL directo |
| Virtual en `preparando` hasta 10 minutos | Permite crear el Meet sin confirmar sin enlace; el horario queda retenido |
| UUID de operación persistido y evento `nura<uuid>` | Reintentos idempotentes: nunca se crea una segunda conferencia para la misma reserva |
| Worker con `LEASE` y `SKIP LOCKED` | Varios workers pueden procesar sin bloquearse ni duplicar trabajo |
| Confirmar solo con Meet válido | Nunca se inventa un enlace ni se declara confirmada una cita sin conferencia |
| Liberar al expirar sin éxito | Evita bloquear el horario indefinidamente y conserva datos para recuperación |
| Acceso virtual estable de NURA | El paciente entra por un endpoint autenticado; no se promete un código Google permanente ni se reutilizan conferencias |
| No exponer enlaces en listados | Reduce filtración de datos y obliga a revalidar propiedad y vigencia |
| `PUT` bloqueado si hay citas vigentes | Evita modificar disponibilidad que afecte citas; el flujo completo pertenece a la etapa 2 |
| Coexistencia conservadora con el modelo anterior | No se convierten ni reinterpretan datos sin política aprobada |
| Migraciones no destructivas | Se detienen ante duplicados o traslapes en lugar de borrar o alterar datos |

### Decisiones diferidas a etapa 2

- Cancelación y transiciones asociadas.
- Reagendamiento con plazos: especialista 3 h, paciente 6 h, límite inclusivo.
- Cambio de franja pendiente: aplicar solo si todas las citas afectadas aceptan y quedan reagendadas; un rechazo descarta el cambio sin revertir reagendas ya acordadas.
- Edición/eliminación de excepciones y su interacción con franjas.
- Flujo de aprobación de reservas.

---

## 8. Integración con Google Meet

### 8.1 Autorización

- Cuenta organizadora de NURA (para pruebas se usaron cuentas personales autorizadas).
- Cliente OAuth de tipo **Aplicación de escritorio**, independiente del cliente web de inicio de sesión.
- Alcances: `calendar.events.owned` y `calendar.calendars.readonly`.
- Credenciales y token fuera del repositorio, en un directorio privado con acceso restringido.
- `autorizar_google.py` valida permisos y calendario antes de guardar el token; `--comprobar` verifica sin abrir consentimiento.

### 8.2 Identidad del evento

- `operacion_meet`: UUID persistido en la cita.
- `evento_meet`: `"nura" + UUID.hex`.
- Marcas privadas en el evento: `nura_reserva` y `nura_tipo` (`cita` o `prueba`).
- Reintentar con la misma operación consulta el mismo evento; no se genera otro UUID.

### 8.3 Cola y worker

- La cita virtual se crea en `preparando` y retiene el horario.
- El worker reclama lotes con `FOR UPDATE SKIP LOCKED`, asigna un lease corto (45 s) y confirma el lease antes de llamar a Google.
- Resultado posible: `lista` (confirma), `pendiente` (reintenta), `fallida` (libera).
- Las preparaciones vencidas (más de 10 minutos) se consultan una última vez: si están listas se confirman; si no, se cancelan y liberan el horario.
- Reintentos, expiración y recuperación persisten entre reinicios.

Comandos:

```powershell
..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json"
..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json" --una-vez
```

También se admite `GOOGLE_MEET_TOKEN` con la ruta privada. Opciones: `--una-vez` y `--intervalo` (20 s por defecto).

### 8.4 Evidencia real

| Verificación | Resultado |
|---|---|
| Reserva virtual real (cita 1) | `preparando` → `confirmada` |
| Evento en Google | único: `nurac94ccae4ee04430c8a7320baed48ad09` |
| Enlace API vs Google | coincidente |
| Acceso virtual | incluyó la cita |
| Bloque | dejó de ofrecerse |
| Ronda manual (cita 7) | `confirmada`, evento único `nura7508a5ba99d149259c88c066e7cb1378`; evento retirado al cerrar la prueba (`status: cancelled`) |

---

## 9. Migraciones y operación

### 9.1 Orden y destino

| Migración | Base | Contenido |
|---|---|---|
| `004_especialistas_admin.sql` | `auth_db` | Especialistas y administración (requisito previo) |
| `005_schedule_franjas.sql` | `schedule_db` | `franja_disponibilidad`, `btree_gist`, índices |
| `006_patient_usuario_unico.sql` | `patients_db` | `uq_paciente_usuario` |
| `007_citas_reserva.sql` | `schedule_db` | Columnas de cita, estados y exclusiones |

Equivalentes para instalación nueva: `docker-init/08`, `09` y `10`.

### 9.2 Garantías de las migraciones

- Se ejecutan en transacción.
- 006 y 007 usan `lock_timeout` de 10 s y bloqueo explícito de la tabla; 005 solo crea la tabla nueva.
- 006 se detiene si hay vínculos duplicados.
- 007 se detiene si hay citas vigentes solapadas por especialista o paciente.
- No borran, convierten ni reinterpretan datos anteriores.
- 007 requiere que 005 se haya aplicado (comparte `btree_gist`).

### 9.3 Aplicación local realizada

El 6 de noviembre de 2026 se respaldaron `schedule_db`, `patients_db` y `auth_db` y se aplicaron 005/007 en `schedule_db` y 006 en `patients_db`. Se verificaron columnas, restricciones e índices. Los respaldos están en `D:\NURA-respaldos`.

### 9.4 Verificación posterior

```sql
-- Tabla y restricciones de franjas
SELECT to_regclass('public.franja_disponibilidad');
SELECT conname FROM pg_constraint
WHERE conrelid = 'public.franja_disponibilidad'::regclass;

-- Columnas y restricciones de citas
SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='cita' ORDER BY ordinal_position;
SELECT conname FROM pg_constraint
WHERE conrelid='public.cita'::regclass;

-- Unicidad de paciente
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid='public.paciente'::regclass;
```

---

## 10. Configuración y ejecución

### 10.1 Requisitos

- Python 3.10 o superior (el entorno local se recreó con 3.13.4).
- PostgreSQL local (contenedor `NURApostgres`, `127.0.0.1:5433`).
- Docker para las pruebas de PostgreSQL aislado.
- Dependencias de `requirements.txt` y, para pruebas, `backend/requirements-dev.txt`.
- Credenciales de Google solo si se va a usar Meet real.

### 10.2 Variables de entorno

Crear `backend/schedule_service/.env` a partir de `.env.example` (nunca versionarlo):

| Variable | Uso |
|---|---|
| `DB_USER`, `DB_PASSWORD` | Credenciales PostgreSQL |
| `DB_HOST`, `DB_PORT` | Servidor y puerto (local: `localhost`, `5433`) |
| `DB_NAME` | `schedule_db` |
| `AUTH_DB_NAME` | `auth_db` |
| `PATIENTS_DB_NAME` | `patients_db` |
| `JWT_SECRET` | Debe coincidir con la API principal; sin él, los endpoints protegidos responden 503 |
| `GOOGLE_MEET_TOKEN` | Ruta privada al token OAuth (opcional si se usa `--token`) |

Las tres bases deben estar en el mismo servidor y el usuario debe poder consultar `usuario`/`especialistas` y `paciente`.

### 10.3 Puesta en marcha

```powershell
# Desde backend
.\.venv\Scripts\python.exe -m pip install -r schedule_service\requirements.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt

# Desde backend/schedule_service
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Documentación interactiva: `http://127.0.0.1:8001/docs`.

### 10.4 Worker

```powershell
# Desde backend/schedule_service
..\.venv\Scripts\python.exe worker_meet.py --token "<ruta privada>"          # continuo
..\.venv\Scripts\python.exe worker_meet.py --token "<ruta privada>" --una-vez # una pasada
```

### 10.5 Vinculación de pacientes

```powershell
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8           # solo diagnóstico
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8 --aplicar # crea si no existe
```

### 10.6 Verificación del proyecto

```powershell
# Pruebas del microservicio
..\.venv\Scripts\python.exe -m unittest discover -s test -t . -v

# PostgreSQL aislado (requiere Docker)
..\.venv\Scripts\python.exe -m unittest -v test.test_postgres_isolated

# Smoke test del backend
cd ..
.\.venv\Scripts\python.exe smoke_test.py

# Frontend (sin cambios en esta etapa)
npm --prefix frontend run build
npm --prefix frontend run lint
```

---

## 11. Verificación y resultados

### 11.1 Pruebas automatizadas

- **108 pruebas** en total.
- Cobertura de: JWT y roles, vínculo de paciente, provisión, excepciones, zonas IANA, repeticiones, franjas, horarios, citas, cola Meet, OAuth y cliente de Google.
- `test/test_postgres_isolated.py`: crea un contenedor PostgreSQL propio, aplica migraciones 004–007 y las inicializaciones equivalentes, prueba persistencia, resultados parciales, fallos, concurrencia, SQL directo y expiración/confirmación de Meet con cliente simulado.
- Smoke test, build y lint pasan.
- Única advertencia conocida: deprecación futura de Starlette/httpx; no afecta resultados.

### 11.2 Ronda manual por API (7 nov 2026)

| Bloque | Casos | Resultado |
|---|---|---|
| Seguridad e identidad | 5 | PASS |
| Disponibilidad y franjas | 6 | PASS |
| Horarios y zonas | 4 | PASS |
| Reservas presenciales y carreras | 7 | PASS |
| Virtual + Meet real | 4 | PASS |
| Consulta, propiedad y acceso | 6 | PASS |
| Provisión (dry-run) | 1 | PASS |
| **Total** | **33** | **33/33 PASS** |

Informe detallado: `D:\NURA-respaldos\pruebas_manuales_20261107\resultados.md`.

Incidencias de la ronda:

- La primera reserva virtual venció por demora antes de ejecutar el worker; se usó como validación del camino de expiración: cita `cancelada`, sin evento y bloque liberado.
- Se repitió la reserva dentro de la ventana y el worker la confirmó.
- El evento real de la ronda se retiró al terminar; los datos temporales se eliminaron.

### 11.3 Estado local tras el cierre

- `schedule_db`: 1 cita y 1 franja (las de la verificación original).
- `patients_db`: 1 paciente.
- `auth_db`: 2 usuarios (especialista 5 y paciente 6).
- Servidor detenido.

---

## 12. Limitaciones y riesgos conocidos

| Riesgo | Impacto | Mitigación / estado |
|---|---|---|
| `docker-compose.yaml` contiene una contraseña real como valor por defecto | Bloquea un commit seguro | Corregir o excluir antes del commit; pendiente |
| Cambios sin commitear | No hay respaldo versionado del trabajo | Revisar diff y commitear cuando se autorice |
| Datos sintéticos conservados (cita 1 y su evento) | Residuos en el volumen local | Decidir si se retiran; requiere método y autorización |
| Política de eventos inciertos no definida | Podrían quedar eventos huérfanos en Google | Persistir UUID/evento; definir limpieza en etapa posterior |
| Token OAuth de prueba puede caducar (modo pruebas) | El worker no podrá confirmar | Reautorizar; nunca inventar enlaces |
| Modelo anterior de disponibilidad y excepciones sin convertir | Esas fechas no se ofertan; excepciones sin edición/eliminación | Coexistencia conservadora; conversión y CRUD pendientes |
| Sin cancelación/reagenda | El usuario no puede liberar una cita desde la API | Etapa 2 |
| Sin integración de frontend | Solo API y Swagger | Etapa posterior |
| Sin endurecimiento de producción | Sin rate limiting, auditoría ni rotación | No presentar como listo para producción |
| Advertencia Starlette/httpx | Ruido en pruebas | Seguimiento; no bloquea |
| Secuencias de identidad avanzan en conflictos | Saltos en `id_cita` | Inofensivo; no afecta integridad |

---

## 13. Acciones pendientes

1. Corregir o excluir `docker-compose.yaml` para no versionar la contraseña.
2. Revisar el diff completo y excluir secretos, `.venv`, dumps y builds.
3. Autorizar el commit/merge a `develop`.
4. Decidir el destino de la cita 1 y su evento de Google.
5. Definir la política de limpieza de eventos inciertos.
6. Planificar la etapa 2 (cancelación, reagenda, excepciones).
7. Integrar el frontend cuando se acuerde el contrato de consumo.

---

## 14. Anexos

### A. Archivos clave para la ejecución

| Ruta | Necesario para |
|---|---|
| `backend/schedule_service/app/` | Código del servicio |
| `backend/schedule_service/requirements.txt` | Dependencias del servicio |
| `backend/requirements-dev.txt` | Pruebas (`httpx`, `cryptography`) |
| `backend/schedule_service/.env` | Configuración local (privado) |
| `backend/migrations/004–007` | Esquema de identidad y agenda |
| `docker-init/08–10` | Instalación nueva |
| `backend/schedule_service/worker_meet.py` | Confirmación de citas virtuales |
| `backend/schedule_service/vincular_paciente.py` | Provisión de pacientes |
| `backend/schedule_service/autorizar_google.py` | OAuth de Meet |
| `backend/schedule_service/test/probar_google_meet.py` | Prueba técnica controlada |
| `D:\NURA-secretos\google\` | Credenciales y token (nunca versionar) |

### B. Comandos de referencia rápida

```powershell
# API
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001

# Worker (una pasada)
..\.venv\Scripts\python.exe worker_meet.py --token "<token>" --una-vez

# Pruebas
..\.venv\Scripts\python.exe -m unittest discover -s test -t . -v
..\.venv\Scripts\python.exe -m unittest -v test.test_postgres_isolated

# Vinculación
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario 8 --aplicar

# Google
..\.venv\Scripts\python.exe autorizar_google.py --token "<token>" --comprobar
```

### C. Evidencia y respaldos

| Elemento | Ruta |
|---|---|
| Respaldos previos a migraciones | `D:\NURA-respaldos\*_20261106_232744.dump` |
| Respaldos previos a la ronda manual | `D:\NURA-respaldos\*_antes_pruebas_manuales_20261106_233742.dump` |
| Informe de la ronda manual | `D:\NURA-respaldos\pruebas_manuales_20261107\resultados.md` |
| Credenciales y token de Google | `D:\NURA-secretos\google\` (privado) |

### D. Glosario

- **Franja:** intervalo de disponibilidad de una especialista en una fecha concreta.
- **Bloque:** subdivisión reservable de una franja según su duración.
- **Preparando:** estado virtual mientras se genera el Meet; retiene el horario.
- **Lease:** alquiler temporal que impide que dos workers procesen la misma cita.
- **Exclusión GiST:** restricción de PostgreSQL que impide intervalos solapados.
- **IANA:** identificador de zona horaria, por ejemplo `America/Mexico_City`.

---

*Fin del reporte.*
