# Auditoría técnica del Proyecto NURA

**Tipo de documento:** Auditoría de arquitectura y verificación de alcance
**Fecha:** 2 de diciembre de 2026
**Repositorio auditado:** `C:\orozc\NURA` (rama de trabajo local)
**Naturaleza del análisis:** estático y de solo lectura. No se ejecutó `build`, `lint` ni las suites de prueba; no se modificó ningún archivo de código fuente ni de configuración.
**Objetivo:** contrastar el estado real del código contra el Enunciado del Alcance, el Diseño de Arquitectura (IEEE 1016), los Criterios de Éxito y el Plan de Calidad de la materia.

> **Nota sobre los documentos base.** El repositorio no contiene los documentos formales de la materia (Enunciado del Alcance, IEEE 1016, Criterios de Éxito, Plan de Calidad). Búsquedas en todo el árbol (`*.md`) no arrojaron coincidencias para “enunciado”, “criterios de éxito”, “plan de calidad” ni “IEEE 1016”. Por ello, la matriz de trazabilidad de la sección 9 se construye contra los documentos de alcance y diseño que sí existen en el repo (`README.md`, `requirements.md`, `contexto-proyecto-nura.md`, `DESIGN.md`, `tasks.md`) y deja marcados los casilleros de los cuatro referentes externos como *documento base no disponible*. No se inventó ningún criterio.

---

## 0. Metodología, alcance y limitaciones

### 0.1 Fuentes inspeccionadas

| Fuente | Uso en esta auditoría |
|---|---|
| `backend/app/**/*.py` y `backend/app/main.py` | Endpoints, servicios, seguridad y lógica de negocio |
| `backend/schedule_service/**/*.py` | Microservicio de agenda, citas, pagos y avisos |
| `backend/{auth,clinic,diary,program,social}_service/**` | Verificación de servicios esqueleto |
| `backend/migrations/*.sql` (59 archivos) y `docker-init/*.sql` (62 archivos) | Reconstrucción del esquema de base de datos |
| `frontend/src/**/*.{jsx,js,css}` | Rutas, pantallas, menús y consumo de API |
| `frontend/tests/**` y `backend/*_smoke_test.py` | Inventario de pruebas |
| `README.md`, `DEVELOPING.md`, `DECISIONS.md`, `DESIGN.md`, `contexto-proyecto-nura.md`, `requirements.md`, `tasks.md`, `docs/**` y los `MEMORY.md` por servicio (`backend/`, `frontend/`, `docs/comunidad/`) | Alcance declarado, decisiones y operación |
| `package.json`, `requirements*.txt`, `docker-compose.yaml`, `.env.example`, `vite.config.js` | Stack, dependencias y configuración |

### 0.2 Convención de evidencia

Toda afirmación relevante se acompaña de la ruta del archivo y, cuando aporta precisión, del número de línea. Las cifras de endpoints y tablas provienen del conteo directo sobre el código y los SQL, no de la documentación.

### 0.3 Limitaciones declaradas

1. **Sin ejecución dinámica.** No se verificó el comportamiento en tiempo de ejecución ni se levantó PostgreSQL. La validez funcional se infiere del código y de los tests existentes, no de una corrida propia.
2. **Esquema reconstruido.** El esquema se reconstruyó de `docker-init/` (estado acumulado para volúmenes nuevos) y se contrastó con `backend/migrations/`. Una base ya migrada podría diferir si alguna migración no se aplicó; el propio README advierte que varias migraciones se aplican de forma manual.
3. **Documentos externos ausentes.** Los cuatro referentes de la materia no están en el repo (ver nota inicial).
4. **Datos clínicos y credenciales.** No se accedió a `.env`, bases reales ni datos de pacientes. `backend/.env` existe localmente pero no se leyó su contenido.

---

## 1. Resumen ejecutivo y matriz de cumplimiento

### 1.1 Diagnóstico general

NURA es un **monorepo** con una SPA en React y una API REST en FastAPI sobre PostgreSQL. La implementación real va bastante más allá de un prototipo de login: autenticación persistente con JWT + cookie HttpOnly, talleres/cursos con fichas y evidencias en Google Drive (real o simulado), foro con moderación y auditoría, diario y expediente nutricional persistentes, y un **microservicio de agenda** separado con prevención de solapamiento a nivel de base de datos.

Al mismo tiempo, el repositorio **no implementa por completo el alcance declarado** en `contexto-proyecto-nura.md`: el rol de Psicóloga no tiene módulo funcional (solo un `README.md`), el panel profesional de psicología y el historial interdisciplinario no existen como tales, y quedan archivos de prototipos huérfanos que no se montan en pantalla. La IA de resúmenes existe y está conectada, pero es un generador de borradores con aprobación, no un sistema clínico autónomo. Las notificaciones se limitan a correo (recordatorios de actividades y avisos de citas) y avisos internos en pantalla; no hay campana, push ni cola genérica de notificaciones.

### 1.2 Matriz de cumplimiento por módulo del alcance

Estados: **Implementado** (código real conectado frontend↔backend↔BD) · **Parcial** (existe pero limitado o solo para un rol) · **Simulado** (mock o URL de demostración) · **No implementado**.

| Módulo del alcance | Estado | Evidencia / matiz |
|---|---|---|
| Autenticación, JWT y RBAC | **Implementado** | `backend/app/modules/autenticacion/*`, `auth_session`, roles `tipo` en `usuario` y tabla `admins` |
| Agenda, disponibilidad y no superposición | **Implementado** (solo nutrición) | `backend/schedule_service/*`, restricciones `EXCLUDE USING gist` en `cita` y `franja_disponibilidad` |
| Expedientes clínicos y notas | **Parcial** | Expediente y notas de **nutrición** en `patients_db`; no hay expediente de psicología |
| Historial interdisciplinario | **No implementado** | No hay tabla, endpoint ni vista que comparta nutrición y psicología; el diario se comparte solo con la nutrióloga activa |
| Talleres/Cursos, fichas, recursos, evidencias | **Implementado** | `backend/app/modules/talleres/*`, tablas `taller*` en `auth_db` |
| Historial de ediciones de talleres | **Parcial** | Existe “dossier” exportado (`export_drive_file_id`) y `actualizada_en`; no hay bitácora de versiones por edición |
| Comunidad/Foro y moderación | **Implementado** | `backend/app/modules/comunidad/*`, tablas `foro_*` |
| Facebook (muro de la página) | **Parcial/Simulado** | Consumo real de Graph API si hay token; en su ausencia, datos simulados (`docs/FACEBOOK.md`) |
| Notificaciones y recordatorios | **Parcial** | Correo SMTP/Resend y avisos internos; sin campana, push ni tabla genérica de notificaciones |
| IA: resúmenes automáticos | **Implementado (con salvaguardas)** | Groq u Ollama; borrador editable y aprobación por la nutrióloga (`paciente/summary*.py`) |
| Chatbot conversacional | **Parcial** | `backend/app/modules/chatbot/*`: intenciones predefinidas y clasificación opcional con Gemini; fuera de los temas NURA no responde |
| Google Drive | **Implementado con modo simulado** | `DRIVE_MODE` (`auto`, `real` o `mock`); en mock devuelve enlaces simulados |
| Google Meet | **Parcial** | Real en citas virtuales (cola + worker, condicionado a credenciales); simulado en sesiones de actividades (`meetDemo.js`) |
| Correo/SMTP | **Implementado** | Gmail SMTP o Resend (`mailer.py`, `recordatorios_actividades.py`, `avisos.py`) |
| OAuth Google (login y calendario) | **Implementado condicionado a credenciales** | Google Identity Services y OAuth de Calendar; se activan solo con variables configuradas |

### 1.3 Cifras del repositorio

| Métrica | Valor aproximado |
|---|---|
| Declaraciones de ruta HTTP (`@router.*`) | 168 (API principal + microservicio de agenda) |
| Archivos de migración SQL | 59 en `backend/migrations/` |
| Scripts SQL de inicialización | 62 en `docker-init/` |
| Bases de datos PostgreSQL | 5 (`auth_db`, `patients_db`, `diary_db`, `schedule_db`, `programs_db`) |
| Tablas con esquema activo | 57 entre las cinco bases (ver sección 3) |
| Scripts de prueba en backend | 14 `*smoke_test.py` en `backend/` + 44 archivos en `schedule_service/test/` |
| Archivos de prueba en frontend | 35 en `frontend/tests/` (`.test.mjs`, `.test.js`, `.browser.cjs`) |
| Módulos de frontend | 8 (`admin`, `autenticacion`, `chatbot`, `inicio`, `nutriologo`, `paciente`, `profesional`, `psicologo`) |

---

## 2. Stack tecnológico y arquitectura real

### 2.1 Stack declarado y stack efectivo

| Capa | Tecnología real | Evidencia |
|---|---|---|
| Frontend | React 19.2.7, React DOM 19.2.7, Vite 8.1.0, Tailwind CSS 4.2.4 (`@tailwindcss/vite`), `@tabler/icons-react`, fuentes Fraunces/Inter | `frontend/package.json` |
| Linting | `oxlint` (no ESLint) | `frontend/package.json` línea 10 |
| Backend API | Python + FastAPI (`>=0.115,<1`), Uvicorn, PyJWT, `psycopg[binary]` 3.x | `backend/requirements.txt` |
| Hash de contraseñas | `argon2-cffi` (Argon2id) | `backend/requirements.txt`, `backend/app/modules/autenticacion/service.py` |
| Validación | Pydantic a través de FastAPI + `email-validator` | `requirements.txt`, `schemas.py` |
| Google | `google-auth`, `google-api-python-client`, `google-auth-oauthlib` | `requirements.txt` |
| PDF | `fpdf2` (dossier de talleres) | `requirements.txt` |
| Cifrado simétrico | `cryptography` (Fernet para refresh tokens de calendario) | `requirements.txt`, `docker-init/31-calendario-google.sql` |
| Base de datos | PostgreSQL 18.6 en Docker, puerto local `5433` | `docker-compose.yaml` |
| Servicio de agenda | FastAPI + SQLAlchemy async (`sqlalchemy`, `asyncpg`) en `backend/schedule_service` | `backend/schedule_service/app/main.py`, `database.py` |
| Legacy | Aplicación Agent-Native/Nitro/TypeScript/Drizzle conservada sin ejecutar | `legacy/agent-native/`, `README.md` líneas 61–62 |

**Observación objetiva:** el stack efectivo coincide con el “stack oficial” de `contexto-proyecto-nura.md` (React + JavaScript, FastAPI, PostgreSQL, JWT/RBAC, OAuth) salvo en dos puntos: (a) **MongoDB no se usa**; el diseño es exclusivamente relacional; (b) el frontend **no usa una librería de ruteo** (React Router y similares están ausentes).

### 2.2 Patrón arquitectónico implementado

El sistema combina tres patrones:

1. **Monolito modular** para la API principal (`backend/app/modules/*`): un único proceso FastAPI monta routers por dominio (`autenticacion`, `diario`, `paciente`, `talleres`, `comunidad`, `actividades`, `calendario`, `resenas`, `chatbot`).
2. **Microservicio separado** para la agenda (`backend/schedule_service`, puerto 8001), con su propia base `schedule_db` y workers de Meet, pagos, reagendas y avisos.
3. **Database-per-domain**: cinco bases PostgreSQL separadas (`docker-init/00-docker-init.sql`), lo que aporta aislamiento pero **impide llaves foráneas entre dominios**.

La API principal se monta así: `backend/main.py` → `app.main:app`; `app/main.py` registra los routers y un `GET /health`. El servicio de agenda tiene su propio `app/main.py` con `GET /health` y `GET /health/db`.

**Servicios `*_service`:** `auth_service`, `clinic_service`, `diary_service`, `program_service` y `social_service` contienen solo `app/main.py`, `app/database.py` y `app/__init__.py` (esqueletos). El único servicio separado con implementación real es `schedule_service`. Esto coincide con el README (“los servicios separados son una estructura inicial”) y debe reflejarse como deuda de arquitectura: la modularidad por microservicios está **diseñada pero no materializada** salvo en agenda.

### 2.3 Estructura real de carpetas

**Raíz**

```
NURA/
├── backend/            API FastAPI, microservicio de agenda, migraciones y pruebas
├── frontend/           SPA React + Vite
├── docker-init/        SQL de inicialización de las 5 bases
├── docs/               Documentación operativa y de módulos
├── legacy/agent-native/ Versión anterior (no se instala ni compila)
├── imagenes/           Recursos gráficos
├── AGENTS.md, README.md, DEVELOPING.md, DECISIONS.md, DESIGN.md,
│   contexto-proyecto-nura.md, requirements.md, tasks.md
├── docker-compose.yaml, package.json, vercel.json
```

**Backend**

```
backend/
├── app/
│   ├── main.py                 Montaje FastAPI + CORS
│   ├── cloud_jobs.py           Tareas HTTP privadas (recordatorios, calendarios)
│   ├── mailer.py               Envío de correo (Gmail SMTP o Resend)
│   ├── upload_limits.py
│   └── modules/
│       ├── autenticacion/      login, registro, sesión, Google, recuperación, admin
│       ├── diario/             diario del paciente + compartición con especialista
│       ├── paciente/           pacientes, expediente, notas, resumen IA
│       ├── talleres/           cursos, fichas, recursos, evidencias, chat, Drive
│       ├── actividades/        calendario, próximas, solicitudes y pagos
│       ├── comunidad/          Facebook, foro, moderación, notificaciones
│       ├── calendario/         suscripción .ics y Google Calendar
│       ├── resenas/            reseñas de la portada y admin
│       └── chatbot/            asistente conversacional
├── schedule_service/           microservicio de agenda (activo, puerto 8001)
├── auth_service/               esqueleto
├── clinic_service/             esqueleto
├── diary_service/              esqueleto
├── program_service/            esqueleto
├── social_service/             esqueleto
├── migrations/                 59 migraciones SQL incrementales
├── *.py                        smoke tests, seeders y utilidades de migración
├── requirements.txt
└── main.py                     entrada compatible `uvicorn main:app`
```

**Frontend**

```
frontend/src/
├── App.jsx                     ruteo manual + guard de sesión + roles
├── main.jsx
├── styles.css
├── components/                 componentes compartidos (calendario, fichas, chat, etc.)
├── services/                   clientes HTTP por dominio (api, agenda, talleres, foro…)
└── modules/
    ├── inicio/                 portada pública
    ├── autenticacion/          login, registro, recuperación, Google
    ├── paciente/               inicio, agenda, diario, comunidad, perfil, talleres, actividades
    ├── profesional/            inicio, agenda, expediente, gestión, talleres
    ├── admin/                  panel de administración
    ├── chatbot/                asistente flotante
    ├── nutriologo/             solo README (reservado)
    └── psicologo/              solo README (reservado)
```

**Frontend: modelo de navegación.** No hay React Router. `App.jsx` mantiene `path` con `window.history` (`pushState`/`popstate`), renderiza condicionalmente `HomePage`, `LoginPage`, `RegisterPage`, `RecoveryPage`, `Dashboard`, `ProfessionalDashboard` o `AdminDashboard`, y resuelve el rol desde `session.profile.rol` (`Nutrióloga`, `Psicóloga` o `Admin`; el resto se trata como paciente). Las subsecciones del dashboard se controlan con query params (`seccion`, `vista`, `actividad`, `ficha`, `cita`). La sesión se restaura al arrancar con `POST /session/restore` y se renueva por actividad (`App.jsx` líneas 49–90).

---

## 3. Base de datos y esquema implementado

### 3.1 Panorama

`docker-init/00-docker-init.sql` crea cinco bases: `auth_db`, `patients_db`, `diary_db`, `schedule_db` y `programs_db`. El backend activo usa las cuatro primeras; `programs_db` conserva un esquema heredado que **no se referencia desde el código activo** (los servicios que la usarían son esqueletos).

| Base | Dominio | Tablas |
|---|---|---|
| `auth_db` | Cuentas, perfiles, talleres, comunidad, calendario, transferencias | 32 |
| `patients_db` | Paciente, expediente, notas, mediciones | 4 |
| `diary_db` | Diario y permisos de compartición | 3 |
| `schedule_db` | Disponibilidad, citas, reagendas, pagos y avisos | 13 |
| `programs_db` | Cohortes/cursos/eventos heredados | 5 |

### 3.2 `auth_db`

| # | Tabla | Columnas y restricciones principales |
|---|---|---|
| 1 | `usuario` | `id_usuario` int identity PK · `nombre` varchar(120) NOT NULL · `contrasena` varchar(255) NOT NULL · `correo` varchar(100) NOT NULL, UNIQUE (`usuario_correo_key`) e índice único `lower(correo)` · `tipo` varchar(30) NOT NULL · `ocupacion` varchar(80) · `descripcion` varchar(500) · `creada_con_google` bool NOT NULL DEFAULT false · `pseudonimo` varchar(32) · `usar_pseudonimo` bool NOT NULL DEFAULT true · `metas` varchar(640) · `telefono` varchar(20) · `must_change_password` bool NOT NULL DEFAULT false · índice `idx_usuario_correo` |
| 2 | `usuario_avatar` | `id_usuario` int PK FK→`usuario` ON DELETE CASCADE · `imagen` bytea NOT NULL · `content_type` varchar(20) CHECK ∈ {image/png, image/jpeg, image/webp} · `actualizada` timestamptz DEFAULT now() |
| 3 | `cuenta_social` | `id_usuario` FK→`usuario` ON DELETE CASCADE · `proveedor` varchar(30) CHECK = 'google' · `sujeto_proveedor` varchar(255) · PK (`proveedor`,`sujeto_proveedor`) · UNIQUE (`id_usuario`,`proveedor`) |
| 4 | `google_login_nonce` | `nonce_hash` char(64) PK · `expires_at` timestamptz NOT NULL · índice por expiración |
| 5 | `auth_session` | `session_id` uuid PK · `cookie_hash` char(64) UNIQUE NOT NULL · `account_type` text CHECK ∈ {usuario, admin} · `account_id` int CHECK > 0 · `created_at`, `last_activity_at`, `revoked_at` · índice parcial por cuenta activa |
| 6 | `recuperacion_limite` | `clave` char(64) PK · `solicitudes` timestamptz[] DEFAULT '{}' |
| 7 | `recuperacion_contrasena` | `token_hash` char(64) PK · `cuenta_tipo` text CHECK ∈ {usuario, admin} · `cuenta_id` int · `contrasena_firma` char(64) · `creada_en`, `vence_en`, `usada_en` · índice por cuenta |
| 8 | `revocacion_sesion` | `cuenta_tipo` text CHECK ∈ {usuario, admin} · `cuenta_id` int · `desde` timestamptz · PK (`cuenta_tipo`,`cuenta_id`) |
| 9 | `especialistas` | `id_especialista` serial PK · `id_usuario` int UNIQUE FK→`usuario` ON DELETE CASCADE · `cedula_profesional` varchar(20) · `telefono` varchar(20) · `descripcion` varchar(500) · `estado` bool NOT NULL DEFAULT true |
| 10 | `admins` | `id_admin` int identity PK · `nombre` varchar(100) NOT NULL · `correo` varchar(254) UNIQUE NOT NULL · `contrasena` varchar(255) NOT NULL · `created_at` timestamptz DEFAULT now() |
| 11 | `taller` | `id_taller` bigint PK identity · `nombre` varchar(120) · `descripcion` text · `fecha_inicio`/`fecha_fin` date · `modalidad` varchar(30) CHECK ∈ {En línea, Presencial, En línea y presencial} · `cupo_maximo` int CHECK > 0 · `estado` varchar(20) CHECK ∈ {Borrador, Publicado, Cerrado} · `carpeta_drive_id` · `creada_por` FK→`usuario` · `creada_en`, `actualizada_en` · `palabras_clave` text[] DEFAULT '{}' · `tipo_programa` text CHECK ∈ {Curso, Taller, Evento, Conferencia} · `numero_sesiones` int CHECK 1–100 · `hora_inicio` time · `ponente` text · `calendario` jsonb DEFAULT '[]' CHECK array · `precio_centavos` int CHECK 0–99,999,999 · `sede`, `enlace` text · `export_drive_file_id`, `export_generada_en` · `fecha_pago_inicio`/`fecha_pago_fin` date · `confirmacion_automatica` bool DEFAULT false · CHECK `taller_periodo_pago_check` · índices `idx_taller_estado`, `idx_taller_tema` (histórico) |
| 12 | `taller_actividad` | `id_actividad` bigint PK identity · `id_taller` FK→`taller` ON DELETE CASCADE · `titulo` varchar(160) · `instrucciones` text · `tipo` varchar(20) CHECK ∈ 9 valores (Bienvenida, Título, Contenido, Recurso, Nota, Actividad, Autoevaluación, Chat, Despedida) · `permite_archivo` bool DEFAULT true · `carpeta_drive_id` · `creada_en` · `estado` varchar(20) CHECK ∈ {Borrador, Activa, Deshabilitada} DEFAULT Borrador · `vista_previa` bool DEFAULT false · `orden` int DEFAULT 0 · `activada_en` date · índice por taller |
| 13 | `taller_inscripcion` | `id_inscripcion` bigint PK identity · `id_taller` FK→`taller` CASCADE · `id_paciente` FK→`usuario` CASCADE · `inscrita_por` FK→`usuario` · `inscrita_en` · UNIQUE (`id_taller`,`id_paciente`) · `estado` varchar(20) CHECK ∈ {Pendiente, Aceptada, Rechazada} DEFAULT Aceptada · `reserva_pago_hasta` timestamptz · `precio_reservado_centavos` int CHECK 1–99,999,999 · `comprobante_estado` text CHECK ∈ {revision, reemplazo, confirmado} · `comprobante_nombre`, `comprobante_mime`, `comprobante_archivo` bytea, `comprobante_en`, `comprobante_motivo`, `comprobante_version` int DEFAULT 0 · `transferencia_banco`, `transferencia_titular`, `transferencia_clabe`, `transferencia_actualizada_en` · `pago_desde` timestamptz · índices por paciente y por (`id_taller`,`estado`) |
| 14 | `taller_evidencia` | `id_evidencia` bigint PK identity · `id_actividad` FK→`taller_actividad` CASCADE · `id_paciente` FK→`usuario` CASCADE · `comentario` text · `archivo_nombre` varchar(255), `archivo_mime` varchar(100), `archivo_bytes` bigint · `drive_file_id`, `drive_enlace` · `enviada_en` · índice por actividad |
| 15 | `taller_recurso` | `id_recurso` bigint PK identity · `id_actividad` FK→`taller_actividad` CASCADE · `tipo` varchar(10) CHECK ∈ {Archivo, Enlace} · `nombre` varchar(255) · `url` text · `drive_file_id` · `creada_en` · CHECK `(tipo='Archivo') = (drive_file_id IS NOT NULL)` · índice por actividad |
| 16 | `taller_comentario` | `id_comentario` bigint PK identity · `id_actividad` FK CASCADE · `id_autor` FK→`usuario` CASCADE · `texto` varchar(2000) CHECK `btrim(texto) <> ''` · `creada_en`, `actualizada_en` · índice (`id_actividad`,`creada_en`,`id_comentario`) |
| 17 | `taller_recordatorio` | PK (`id_taller`,`id_paciente`,`inicio`) · `id_taller` FK CASCADE · `id_paciente` FK→`usuario` CASCADE · `inicio` timestamptz · `enviado_en` timestamptz NULL · `estado` text CHECK ∈ {enviado, revision, omitido} DEFAULT enviado |
| 18 | `facebook_fijada` | `page_id` varchar(64) CHECK numérico · `posicion` smallint CHECK 1–3 · `post_id` varchar(140) CHECK patrón `n_n` · `creada_en` · PK (`page_id`,`posicion`) · UNIQUE (`page_id`,`post_id`) · CHECK `split_part(post_id,'_',1)=page_id` |
| 19 | `facebook_fijada_evento` | `id` bigint PK identity · `page_id`, `post_id` · `admin_id` int NULL · `accion` varchar(10) CHECK ∈ {fijar, desfijar} · `creada_en` · `actor_id` int NOT NULL · `actor_rol` varchar(20) NOT NULL · CHECK de coherencia actor/admin |
| 20 | `resena_inicio` | `id` int PK identity · `tema` text · `estrellas` smallint CHECK 1–5 · `comentario` text CHECK 10–500 · `estado` text CHECK ∈ {pendiente, aprobada, rechazada} DEFAULT pendiente · `creada_en`, `revisada_en`, `revisada_por` |
| 21 | `foro_publicacion` | `id` bigint PK identity · `id_usuario` FK→`usuario` CASCADE · `texto` varchar(1200) CHECK 3–1200 · `etiqueta` varchar(32) FK→`foro_etiqueta(nombre)` ON UPDATE CASCADE (nullable) · `creada_en`, `actualizada_en` · `estado` varchar(10) CHECK ∈ {Visible, Oculto, Retirado, Pendiente, Rechazado} DEFAULT Pendiente · `version` int CHECK ≥ 0 · índices por autor, estado y etiqueta |
| 22 | `foro_comentario` | `id` bigint PK identity · `publicacion_id` FK CASCADE · `id_usuario` FK CASCADE · `texto` varchar(600) CHECK 2–600 · `creada_en` · `estado` CHECK (5 valores) DEFAULT Pendiente · `version` int CHECK ≥ 0 · índices por publicación, autor y estado |
| 23 | `foro_apoyo` | PK (`publicacion_id`,`id_usuario`) · ambas FK CASCADE |
| 24 | `foro_moderacion_evento` | `id` bigint PK identity · `publicacion_id` bigint NOT NULL · `comentario_id` bigint · `moderadora_id` FK→`usuario` ON DELETE SET NULL · `accion` varchar(12) CHECK ∈ {mantener, ocultar, restaurar, retirar, aprobar, rechazar} · `estado_anterior`/`estado_nuevo` CHECK (5 estados) · `version_anterior` int · `motivo` varchar(500) NULL (CHECK: nulo solo al aprobar/restaurar) · `creada_en` |
| 25 | `foro_reporte` | `id` bigint PK identity · `publicacion_id` FK CASCADE · `comentario_id` FK CASCADE · `reportante_id` FK ON DELETE SET NULL · `motivo` varchar(24) CHECK (5 motivos) · `detalle` varchar(500) DEFAULT '' · `texto_reportado` varchar(1200) · `version_reportada` int · `estado` CHECK ∈ {Pendiente, Resuelto} · `creada_en`, `resuelta_en`, `evento_id` FK · CHECKs de coherencia · índices únicos parciales para evitar reportes duplicados pendientes |
| 26 | `foro_notificacion` | `id` bigint PK identity · `id_usuario` FK CASCADE · `evento_id` bigint UNIQUE FK→`foro_moderacion_evento` CASCADE · `creada_en`, `leida_en` · índices por usuario y no leídas |
| 27 | `foro_etiqueta` | `id` bigint PK identity · `nombre` varchar(32) UNIQUE CHECK 2–32 · `activa` bool DEFAULT true · índice único `lower(nombre)` |
| 28 | `cuenta_transferencia_especialista` | `id_especialista` int PK FK→`especialistas` CASCADE · `banco`, `titular`, `clabe` varchar(18) DEFAULT '' · CHECK `clabe = '' OR clabe ~ '^[0-9]{18}$'` · `actualizada_en` |
| 29 | `calendario_suscripcion` | `id_usuario` int PK FK→`usuario` CASCADE · `nonce` uuid UNIQUE · `activo` bool DEFAULT true · `creada_en`, `actualizada_en` |
| 30 | `calendario_google` | `id_usuario` PK FK CASCADE · `generacion` uuid · `refresh_cifrado` text · `calendario_id` text · `estado` text CHECK ∈ {sin_conectar, conectado, reautorizar, revision} · `ultimo_error`, `sincronizado_en`, `intento_en`, `actualizada_en` |
| 31 | `calendario_google_oauth` | `estado_hash` text PK · `id_usuario` UNIQUE FK→`calendario_google` CASCADE · `navegador_hash`, `verifier_cifrado`, `generacion` uuid, `vence_en` |
| 32 | `calendario_google_evento` | `id_usuario` FK→`calendario_google` CASCADE · `id_cita` int · `evento_id` text · `version_hash` text · PK (`id_usuario`,`id_cita`) |

> Nota: la tabla 11 (`taller`) absorbió las antiguas columnas `tema` y `edicion`, eliminadas por `docker-init/18-talleres-palabras-clave.sql`. Por eso no existe un historial de ediciones como tabla; solo quedan marcas de auditoría (`creada_en`, `actualizada_en`, dossier exportado).

### 3.3 `patients_db`

| # | Tabla | Columnas y restricciones principales |
|---|---|---|
| 1 | `expediente` | `id_expediente` int PK identity · `peso` numeric(5,2) · `estatura` numeric(5,2) · `imc` numeric(4,2) · `razon_existir` varchar(500) · `motivo_consulta` text NOT NULL DEFAULT '' · `antecedentes` text NOT NULL DEFAULT '' · `creado_en`, `actualizado_en` timestamptz DEFAULT now() · `version` int NOT NULL DEFAULT 1 · `objetivo`, `alergias`, `habitos` text NOT NULL DEFAULT '' |
| 2 | `paciente` | `id_paciente` int PK identity · `id_expediente` int UNIQUE FK→`expediente` ON DELETE SET NULL · `id_usuario` int NOT NULL, UNIQUE (`uq_paciente_usuario`) · `nombre` varchar(120) NOT NULL · `telefono` varchar(20) · `correo` varchar(100) · `nombre_expediente` varchar(120) · `telefono_expediente` varchar(20) · `fecha_nacimiento` date · índice `idx_paciente_usuario` |
| 3 | `expediente_nota` | `id_nota` bigint PK identity · `id_expediente` FK→`expediente` · `id_autor` int · `autor_nombre` text · `id_cita` int · `texto` text CHECK 1–5000 · `creada_en` · `solicitud` uuid · UNIQUE (`id_expediente`,`solicitud`) · `agenda_origen` text · `eliminada_en` timestamptz · índice por fecha |
| 4 | `expediente_medicion` | `id_medicion` bigint PK identity · `id_expediente` FK · `fecha` date · `peso`/`estatura`/`cintura`/`cadera`/`ombligo`/`brazo`/`pecho` numeric(5,2) CHECK > 0 · `grasa_corporal` CHECK 0–100 · `grasa_visceral` CHECK ≥ 0 · `edad_metabolica` smallint CHECK 1–150 · CHECK al menos una medida no nula · índice por expediente/fecha |

### 3.4 `diary_db`

| # | Tabla | Columnas y restricciones principales |
|---|---|---|
| 1 | `diario` | `id_diario` int PK identity · `id_paciente` int NOT NULL · `fecha_hora` timestamptz DEFAULT now() NOT NULL · `tipo_toma` varchar(50) · `lugar_compania` varchar(255) · `hambre_inicial` smallint CHECK 0–10 · `tipo_hambre` varchar(30) · `estado_emocional` varchar(30) · `otro_estado_emocional` varchar(255) · `alimentos` text · `atencion_comer` smallint CHECK 1–5 · `saciedad_final` smallint CHECK 0–10 · `pensamientos_post_comida` text · `culpa_post_comida` smallint CHECK 0–5 · `emociones` text[] DEFAULT '{}' · `id_solicitud` uuid · índices `idx_diario_paciente_fecha`, `diario_solicitud_unica` UNIQUE (`id_paciente`,`id_solicitud`), `diario_historial_orden`, `diario_propietario` UNIQUE (`id_diario`,`id_paciente`) |
| 2 | `diario_asignacion` | `id_paciente` int · `id_especialista` int · `activa` bool DEFAULT true · `creada_en` · PK (`id_paciente`,`id_especialista`) |
| 3 | `diario_permiso` | `id_permiso` bigint PK identity · `id_diario`, `id_paciente`, `id_especialista` · `autorizada_en`, `revocada_en` · FK (`id_diario`,`id_paciente`) → `diario` ON DELETE CASCADE · FK (`id_paciente`,`id_especialista`) → `diario_asignacion` · índice único parcial de permiso activo |

### 3.5 `schedule_db`

| # | Tabla | Columnas y restricciones principales |
|---|---|---|
| 1 | `disponibilidad` | `id_disponibilidad` int PK identity · `id_especialista` int NOT NULL · `fecha_inicio`/`fecha_fin` date · `dia_semana` smallint CHECK 1–7 · `hora_inicio`/`hora_fin` time · `duracion_minutos` int DEFAULT 60 · CHECK `fecha_fin >= fecha_inicio`, `hora_fin > hora_inicio`, `duracion_minutos > 0` |
| 2 | `excepcion_disponibilidad` | `id_excepcion` int PK identity · `id_especialista` · `fecha` date · `disponible` bool DEFAULT false · `hora_inicio`/`hora_fin` · `motivo` varchar(255) · CHECK de coherencia horario/disponible · UNIQUE (`id_especialista`,`fecha`) |
| 3 | `cita` | `id_cita` int PK identity · `id_paciente`, `id_especialista` int NOT NULL · `fecha_inicio`/`fecha_fin` timestamptz · `modalidad` varchar(20) CHECK ∈ {presencial, virtual} · `estado` varchar(20) CHECK ∈ {preparando, pendiente, pendiente_pago, confirmada, cancelada, completada} DEFAULT confirmada · `ubicacion`, `enlace_virtual` · `fecha_creacion` · `solicitud_vence` timestamptz · `id_franja` bigint · `direccion` varchar(500) · `operacion_meet` uuid · `evento_meet` varchar(255) · `intentos_meet` int DEFAULT 0 · `preparando_desde`, `meet_lease_hasta` · `precio_centavos` int DEFAULT 0 CHECK 0–99,999,999 · `estado_pago` text CHECK ∈ {no_requerido, pendiente, revision, reemplazo, confirmado, cancelado, transferido} · `pago_vence` · `comprobante_nombre`/`mime`/`archivo` bytea/`en`/`motivo`/`version` · `meet_preparacion_fallida` bool DEFAULT false · `transferencia_banco`/`titular`/`clabe`/`actualizada_en` · CHECKs de modalidad, pago y comprobante · **EXCLUDE USING gist** (`id_especialista` + rango) y (`id_paciente` + rango) para impedir solapamiento · índices por especialista/fecha, paciente, franja y preparación |
| 4 | `franja_disponibilidad` | `id_franja` bigint PK identity · `id_especialista` int CHECK > 0 · `fecha` date · `hora_inicio`/`hora_fin` time · `zona_horaria` varchar(100) · `inicio_utc`/`fin_utc` timestamptz · `duracion_minutos` int CHECK > 0 · `grupo_id` uuid · `modalidades` text[] CHECK cardinalidad 1–2 y subconjunto {presencial, virtual} · `ubicacion`, `direccion` · `reservable` bool DEFAULT false · CHECKs de coherencia y **EXCLUDE USING gist** por especialista y rango temporal · índice por especialista/fecha |
| 5 | `consultorio_especialista` | `id_especialista` int PK CHECK > 0 · `ubicacion` varchar(255) CHECK no vacío · `direccion` varchar(500) CHECK no vacío |
| 6 | `contrapropuesta_cita` | `id_cita_original` int UNIQUE FK→`cita` · `id_cita_propuesta` int UNIQUE FK→`cita` · `motivo` varchar(500) CHECK no vacío · `tipo` varchar(10) CHECK ∈ {bloque, manual} · CHECK ids distintos |
| 7 | `reagenda_cita` | `id_reagenda` bigint PK identity · `id_cita_original` FK→`cita` · `id_cita_propuesta` UNIQUE FK→`cita` · `solicitante` varchar(12) CHECK ∈ {paciente, especialista} · `estado` varchar(12) CHECK ∈ {pendiente, preparando, aceptada, rechazada, vencida, cancelada, fallida} DEFAULT pendiente · `creada_en` · CHECK ids distintos · índice único parcial de reagenda pendiente/preparando |
| 8 | `retiro_evento_meet` | `id_retiro` bigint PK identity · `id_cita` UNIQUE FK→`cita` · `operacion_meet` uuid UNIQUE · `fecha_inicio`/`fecha_fin` timestamptz · `estado` varchar(20) CHECK ∈ {pendiente, retirado} · `requiere_verificacion` bool DEFAULT true · `intentos` int DEFAULT 0 · `proximo_intento` timestamptz · `lease_token` uuid, `lease_hasta` · `ultima_salida` CHECK ∈ {retirado, ausente, error} · CHECKs de lease · índice parcial de pendientes |
| 9 | `cambio_franja` | `id_cambio` bigint PK identity · `id_franja` FK→`franja_disponibilidad` · `id_especialista` int CHECK > 0 · `estado` varchar(16) CHECK ∈ {pendiente, revision, aplicado, descartado} · `fecha`, `zona_horaria` · `anterior_inicio`/`anterior_fin`/`anterior_hora_inicio`/`anterior_hora_fin`/`anterior_duracion` · `hora_inicio`/`hora_fin`/`inicio_utc`/`fin_utc`/`duracion_minutos` · `creada_en`, `revisada_en`, `limpieza_pendiente`, `motivo_revision` · CHECKs · índice único parcial activo por franja |
| 10 | `cambio_franja_cita` | `id_cambio` FK→`cambio_franja` · `id_cita` FK→`cita` · `id_reagenda` UNIQUE FK→`reagenda_cita` · PK (`id_cambio`,`id_cita`) |
| 11 | `tarifa_especialista` | `id_especialista` int PK CHECK > 0 · `precio_centavos` int CHECK 0–99,999,999 · `actualizada_en` |
| 12 | `preferencia_avisos_cita` | `id_usuario` int PK CHECK > 0 · `correo` bool DEFAULT true · `zona_horaria` varchar(80) DEFAULT 'America/Mazatlan' · `actualizada_en` |
| 13 | `aviso_cita` | `id_aviso` bigint PK identity · `id_cita` FK→`cita` CASCADE · `tipo` text CHECK ∈ {confirmacion, cancelacion, cambio, recordatorio, aceptacion_pago} · `inicio` timestamptz · `estado` text CHECK ∈ {pendiente, enviado, omitido, revision} DEFAULT pendiente · `creada_en`, `enviada_en` · UNIQUE (`id_cita`,`tipo`,`inicio`) · índice parcial de pendientes · **trigger** `cita_encolar_aviso` que encola avisos según transiciones de estado |

### 3.6 `programs_db` (heredada, sin uso por el backend activo)

| Tabla | Columnas principales |
|---|---|
| `cohorte` | `id_cohorte` int PK · `id_paciente` int · `nombre` varchar(120) · `fecha_cohorte` date |
| `curso` | `id_curso` int PK · `nombre` · `fecha_inicio`/`fecha_final` date · `descripcion` text |
| `evento` | `id_evento` int PK · `nombre` · `fecha_inicio`/`fecha_final` date · `descripcion` text |
| `taller` | `id_taller` int PK · `nombre` · `fecha_inicio`/`fecha_final` date · `actividades` text · `descripcion` text |
| `extra_cohorte` | `id_extra` int PK · `id_cohorte`, `id_taller`, `id_curso`, `id_evento` con FK CASCADE · CHECK exactamente una referencia no nula |

### 3.7 Normalización, índices y manejo de transacciones (ACID)

**Normalización.**
- El modelo está razonablemente normalizado (3FN en lo esencial): entidades separadas para usuario, perfil profesional (`especialistas`), paciente (`paciente`), expediente, nota, medición, taller, ficha, inscripción, evidencia, recurso, comentario, foro, moderación y avisos.
- Hay **desnormalizaciones deliberadas y justificadas**: instantáneas de precio (`precio_reservado_centavos`, `precio_centavos` en `cita`), copia de datos de transferencia (`transferencia_*`), `texto_reportado` y `version_reportada` en reportes, y `autor_nombre` en notas. Sirven para conservar el estado histórico aunque cambie la fuente.
- **Limitación estructural:** al estar en bases distintas, no hay FK entre `usuario` (auth_db) y `paciente`/`diario`/`cita` (otras bases). La integridad referencial entre dominios es **responsabilidad de la aplicación**, no de PostgreSQL. Esto es un riesgo de consistencia y una decisión de arquitectura a documentar en el IEEE 1016.

**Índices.**
- Índices únicos de negocio: correo normalizado (`lower(correo)`), `(id_taller,id_paciente)`, `(id_expediente,solicitud)`, `(id_paciente,id_solicitud)` del diario, `(id_cita,tipo,inicio)` de avisos, etiqueta normalizada del foro.
- Índices parciales para consultas y bloqueos: avisos pendientes, citas en `pendiente_pago`/`revision`, reagenda pendiente, cambio de franja activo, permiso de diario activo, notificaciones no leídas, reportes pendientes.
- Índices de rango temporal y exclusión: `EXCLUDE USING gist` con `btree_gist` en `cita` y `franja_disponibilidad`; es la evidencia más fuerte de prevención de superposición a nivel de BD.
- Índices de orden/paginación: diario por paciente y fecha, notas por expediente y fecha, publicaciones/comentarios por estado e id.

**Transacciones y ACID.**
- Las migraciones usan `BEGIN`/`COMMIT` y, en operaciones sensibles, `LOCK TABLE ... ACCESS EXCLUSIVE` y `SET LOCAL lock_timeout` (p. ej. `docker-init/10-citas_reserva.sql`, `16-schedule_franjas_reservables.sql`).
- El backend principal usa `psycopg` con context manager de conexión (`backend/app/modules/autenticacion/database.py`) y patrones `FOR UPDATE` para serializar operaciones: creación de expediente, moderación, etiquetas, recuperación de contraseña, sesión y calendario.
- El servicio de agenda usa `AsyncSession` con `commit()`/`rollback()` explícitos y `FOR UPDATE` / `FOR UPDATE SKIP LOCKED` para workers y reservas (`schedule_service/app/citas.py`, `cambios_franja.py`, `avisos.py`, `cambios_franja_worker.py`).
- **Idempotencia:** UUID de solicitud en diario (`id_solicitud`) y en notas (`solicitud`), además de `UNIQUE` compuestos, evitan duplicados por reintento.
- **Concurrencia de cupo:** la inscripción a actividades se resuelve en transacción con bloqueo y validación de cupo (`backend/app/modules/talleres/service.py`), y el pago automático ocurre dentro de la misma transacción de la carga del comprobante.
- **Conclusión ACID:** hay evidencia sólida de atomicidad y aislamiento en los flujos críticos (reserva de cita, cupo, pagos, notas idempotentes). La durabilidad depende de PostgreSQL; no hay evidencia de configuración explícita de niveles de aislamiento distintos del predeterminado, ni de un patrón saga/outbox para las operaciones que cruzan bases (p. ej. alta de usuario en `auth_db` y creación de paciente en `patients_db`).

---

## 4. Frontend: rutas, pantallas y menús por rol

### 4.1 Modelo de navegación

No se usa React Router ni otra librería de ruteo. `App.jsx` implementa un router manual:

- El path vive en estado (`useState(window.location.pathname)`) y se sincroniza con `history.pushState`/`replaceState` y el evento `popstate` (`frontend/src/App.jsx:17-33,92-104`).
- La sesión se restaura al arrancar con `POST /session/restore`; el JWT se guarda **solo en memoria** y se renueva por actividad (`App.jsx:49-90,106-117`).
- El rol se resuelve exclusivamente desde `session.profile.rol` comparando cadenas con acento: `'Admin'`, `'Nutrióloga'`, `'Psicóloga'`; cualquier otro valor cae al dashboard de paciente (`App.jsx:151-158`).
- Las subsecciones de cada dashboard se guardan en `?seccion=` y, en paciente, `?vista=`, `?actividad=`, `?ficha=`, `?pago=` y `?cita=` (`frontend/src/services/dashboardSection.js:1-22`; `frontend/src/modules/paciente/pages/Dashboard.jsx:31-131`).

### 4.2 Rutas públicas y protegidas

| Ruta | Componente | Acceso | Evidencia |
|---|---|---|---|
| `/` | `HomePage` | Pública | `App.jsx:148` |
| `/recuperar-contrasena` | `RecoveryPage` | Pública | `App.jsx:149` |
| `/restablecer-contrasena` | `RecoveryPage` (modo reset) | Pública, token en hash | `App.jsx:149`; `RecoveryPage.jsx:8,12-25` |
| `/registro` | `RegisterPage` | Pública | `App.jsx:150` |
| `/iniciar-sesion` | `LoginPage` | Pública | `App.jsx:151-159` |
| `/mi-espacio` sin sesión | `LoginPage` (guard) | Muestra la pantalla de acceso | `App.jsx:151-159` |
| `/mi-espacio` con sesión | `AdminDashboard` / `ProfessionalDashboard` / `Dashboard` | Privada según rol | `App.jsx:152-158` |
| Cualquier otra | “Página no encontrada” | Pública | `App.jsx:160` |

**Observación:** `/mi-espacio` es la única ruta protegida; no existen rutas profundas por módulo. La navegación interna depende de query params, por lo que un enlace directo a una subsección solo funciona si el usuario ya tiene sesión o la restaura.

### 4.3 Menús por rol

El shell compartido es `frontend/src/components/DashboardLayout.jsx` (tabs de escritorio `79-99`, barra inferior móvil `180-201`, menú de cuenta `116-149`).

| Rol | Dashboard | Secciones del menú | Perfil | Chatbot |
|---|---|---|---|---|
| Paciente | `Dashboard` | Inicio, Agenda, Diario, Comunidad, Actividades | Menú de cuenta → “Mi perfil” (no restaurable por URL) | Sí |
| Nutrióloga | `ProfessionalDashboard` | Inicio, Agenda y Citas, Pacientes, Actividades, Comunidad | Menú de cuenta → “Perfil” (incluido en `sectionNames`) | Sí |
| Psicóloga | `ProfessionalDashboard` | Las mismas cinco secciones | Menú de cuenta → “Perfil” | Sí, con sugerencias que omiten “pacientes” |
| Admin | `AdminDashboard` | Especialistas, Reseñas, Comunidad | Sin entrada de perfil | No |

Evidencia: `frontend/src/modules/paciente/pages/Dashboard.jsx:31-37`; `frontend/src/modules/profesional/pages/ProfessionalDashboard.jsx:37-44,386-388`; `frontend/src/modules/admin/pages/AdminDashboard.jsx:10-14,200-209`; `frontend/src/modules/chatbot/ChatAssistant.jsx:271-277`.

### 4.4 Pantallas por rol y origen de datos

#### Público

| Pantalla | Archivo | Datos |
|---|---|---|
| Portada (hero, galería, “Conoce a tu nutrióloga”, esencia, contacto) | `frontend/src/modules/inicio/pages/HomePage.jsx:7-32,126-136` | Estático/local, salvo reseñas |
| Reseñas públicas y envío | `frontend/src/modules/inicio/pages/HomeReviews.jsx` | API `GET/POST /resenas` |
| Login, registro, recuperación | `frontend/src/modules/autenticacion/pages/{LoginPage,RegisterPage,RecoveryPage}.jsx` | API de autenticación |
| Acceso con Google | `frontend/src/modules/autenticacion/googleCoordinator.js`, componentes `GoogleSignIn`/`GoogleAccountLink` | Google Identity Services + API |

#### Paciente

| Sección | Archivos principales | Datos |
|---|---|---|
| Inicio | `paciente/pages/Dashboard.jsx:458-561`; `paciente/inicio/ActividadesInicio.jsx`; `paciente/inicio/CalendarioInicio.jsx` | API: citas, especialistas, actividades, pagos, diario, contrapropuestas y reagendas |
| Agenda | `paciente/agenda/PatientAgenda.jsx` | API del microservicio de agenda (`:8001`) |
| Diario | `paciente/diario/DiarySection.jsx`, `paciente/diario/DiaryHistory.jsx`, `paciente/pages/HungerEmotionsDiary.jsx` | API `/diario` |
| Comunidad | `paciente/comunidad/CommunityFeed.jsx`; `components/comunidad/FacebookFeed.jsx`, `Foro.jsx` | API Facebook y Foro |
| Actividades | `paciente/actividades/ActividadesPaciente.jsx`, `UpcomingActivities.jsx`, `PagoActividad.jsx` | API `/api/v1/actividades` y `/api/v1/workshops` |
| Mis actividades / fichas | `paciente/talleres/MisTalleres.jsx`; `components/Ficha.jsx`, `ChatFicha.jsx`, `VistaParticipanteCurso.jsx` | API de talleres |
| Mi perfil | `paciente/perfil/PatientProfile.jsx`; `CalendarSubscription.jsx`, `GoogleCalendarConnection.jsx` | API de perfil, avatar, contraseña, calendario y baja de cuenta |

#### Profesional (Nutrióloga y Psicóloga)

| Sección | Archivos principales | Datos |
|---|---|---|
| Inicio | `profesional/pages/ProfessionalDashboard.jsx:287-379`; `profesional/inicio/CalendarioProfesional.jsx` | API: citas, disponibilidad, pagos, contrapropuestas, reagendas, actividades y moderación |
| Agenda y Citas | `profesional/agenda/ProfessionalAgenda.jsx`, `AgendaForms.jsx` | API de agenda (`:8001`) |
| Pacientes | `profesional/expediente/PatientsSection.jsx` | API `/pacientes` |
| Expediente | `profesional/expediente/ExpedientePaciente.jsx`, `SharedDiary.jsx`, `SummaryPanel.jsx`, `DeleteNoteButton.jsx` | API de expediente, notas, diario compartido y resumen IA |
| Actividades | `profesional/talleres/GestionTalleres.jsx`, `TalleresAdmin.jsx`, `TallerDetalle.jsx`, `TallerForm.jsx` | API de talleres; enlace Meet local de demostración (`meetDemo.js:1-11`) |
| Comunidad | `profesional/gestion/ComunidadProfesional.jsx`; `Moderacion.jsx` | API Facebook, Foro y moderación |
| Perfil | `ProfessionalDashboard.jsx:410-502` | API de perfil y datos de transferencia |

**Diferencia real entre roles profesionales:** la Psicóloga comparte el dashboard, pero no obtiene expediente clínico propio, no puede moderar (`canModerate=false`, `ComunidadProfesional.jsx:6-17`) y sus citas se excluyen de los calendarios (`CalendarioInicio.jsx:36-42`; README línea 137). “Pacientes” abre la misma lista para ambas, aunque solo la Nutrióloga ve “Abrir expediente” desde Agenda (`ProfessionalDashboard.jsx:382-384`).

#### Admin

| Sección | Archivo | Datos |
|---|---|---|
| Especialistas (alta, edición, contraseña temporal, desvincular Google, activar/desactivar) | `admin/pages/AdminDashboard.jsx:212-349` | API `/admin/especialistas*` |
| Reseñas pendientes (aprobar/rechazar) | `admin/pages/ReviewModeration.jsx` | API `/admin/resenas` |
| Comunidad (Facebook con fijadas) | `admin/pages/AdminDashboard.jsx:210` | API `/api/facebook` |

### 4.5 Clientes HTTP y dos backends

| Cliente | Base URL | Uso |
|---|---|---|
| `frontend/src/services/api.js` | `VITE_API_URL` (default `http://localhost:8000`) | Mayoría de módulos; adjunta JWT y `credentials` |
| `frontend/src/services/agenda.js` | `VITE_AGENDA_URL` (default `http://localhost:8001`) | Citas, disponibilidad, pagos, reagendas y contrapropuestas |
| Servicios por dominio | `perfil.js`, `diario.js`, `pacientes.js`, `talleres.js`, `actividades.js`, `foro.js`, `moderacion.js`, `comunidad.js`, `resenas.js`, `chat.js`, `calendario.js`, `sessionRenewal.js` | Envoltorios tipados por recurso |

### 4.6 Prototipos, mocks y archivos huérfanos

| Elemento | Archivo | Estado |
|---|---|---|
| Modelos de ejemplo del diario/comunidad/expediente/gestión | `paciente/diario/diarioModel.js:51-135`; `paciente/comunidad/comunidadModel.js`; `profesional/expediente/expedienteModel.js`; `profesional/gestion/gestionModel.js` | **Huérfanos**: no se importan; el runtime usa la API |
| Generador de Meet | `profesional/talleres/meetDemo.js:1-11` | **Demo local**: URL aleatoria editable, sin llamada a Google |
| “Sección en preparación” | `components/SeccionEnPreparacion.jsx` | **Huérfano** |
| Portada (actividades y galería) | `inicio/pages/HomePage.jsx:7-32` | **Estático intencional** |
| Preferencias de tema y posición del asistente | `ThemeProvider.jsx`, `FloatingAssistant.jsx` | `localStorage`, no datos de negocio |

Salvo la portada, que es estática de forma intencional, ninguna pantalla montada depende de datos de negocio hardcodeados; los modelos de ejemplo son archivos huérfanos que no se importan.

---

## 5. Backend: inventario de endpoints REST

### 5.1 Conteo

| API | Rutas declaradas | Incluye |
|---|---|---|
| API principal (`backend/app`) | 126 `@router.*` + `GET /health` | 127 |
| Microservicio de agenda (`backend/schedule_service`) | 42 `@router.*` + 4 rutas inline + `GET /health`, `GET /health/db` | 48 |
| **Total** | **168 + 7** | **175 rutas HTTP** |

Fuente: decoradores en `backend/app/**/*.py` y `backend/schedule_service/app/*.py`; montaje en `backend/app/main.py:37-55` y `backend/schedule_service/app/main.py:44-73`.

### 5.2 API principal

| Prefijo / módulo | Endpoints |
|---|---|
| Autenticación (sin prefijo) | `POST /login` · `POST /session/restore` · `POST /session/activity` · `POST /logout` · `GET /perfil` · `POST /registro` · `POST /perfil/actualizar` · `POST /perfil/especialista` · `GET /perfil/transferencia` · `PUT /perfil/transferencia` · `POST /perfil/contrasena` · `POST /perfil/avatar` · `POST /perfil/avatar/eliminar` · `GET /perfil/avatar` · `POST /perfil/eliminar` · `POST /admin/login` · `GET /admin/perfil` · `GET /admin/especialistas` · `POST /admin/especialistas` · `PATCH /admin/especialistas/{id}` · `POST /admin/especialistas/{id}/contrasena` · `POST /admin/especialistas/{id}/google/unlink` · `PATCH /admin/especialistas/{id}/estado` · `GET /auth/google/config` · `POST /auth/google/challenge` · `POST /auth/google` · `GET /auth/google/link` · `POST /auth/google/link` · `POST /auth/recuperar` · `POST /auth/restablecer` |
| Calendario personal | `GET /perfil/calendario` · `POST /perfil/calendario` · `DELETE /perfil/calendario` · `GET /calendario/suscripcion/{token}.ics` |
| Google Calendar | `GET /perfil/calendario/google` · `POST /perfil/calendario/google/conectar` · `GET /calendario/google/callback` · `DELETE /perfil/calendario/google` · `POST /perfil/calendario/google/sincronizar` |
| Tareas internas | `GET /internal/recordatorios` · `GET /internal/calendarios` |
| Diario compartido | `GET /especialista/diario` · `GET /especialista/diario/{entry_id}` |
| Diario | `GET /diario` · `GET /diario/{entry_id}` · `POST /diario` · `POST /diario/{entry_id}/editar` · `POST /diario/{entry_id}/eliminar` |
| Pacientes y expediente (`/pacientes`) | `GET /pacientes` · `GET /pacientes/{user_id}` · `POST /pacientes/{user_id}/datos-generales` · `POST /pacientes/{user_id}/expediente` · `POST /pacientes/{user_id}/expediente/editar` · `GET /pacientes/{user_id}/consultas` · `GET /pacientes/{user_id}/notas` · `POST /pacientes/{user_id}/resumen-ia` · `POST /pacientes/{user_id}/notas` · `DELETE /pacientes/{user_id}/notas/{note_id}` |
| Talleres (`/api/v1`) | `GET /workshops` · `POST /workshops` · `POST /workshops/{id}/edicion` · `POST /workshops/{id}/dossier` · `GET /workshops/{id}` · `GET /workshops/{id}/preview` · `DELETE /workshops/{id}` · `PATCH /workshops/{id}` · `POST /workshops/{id}/activities` · `PUT /workshops/{id}/activities/order` · `POST /workshops/{id}/requests` · `PATCH /workshops/{id}/requests/{id_paciente}` · `DELETE /workshops/{id}/participants/{id_paciente}` · `GET /patients` · `PATCH /activities/{id}` · `DELETE /activities/{id}` · `POST /activities/{id}/resources` · `POST /activities/{id}/resources/link` · `DELETE /activities/{id}/resources/{id_recurso}` · `PATCH /activities/{id}/resources/{id_recurso}` · `GET /activities/{id}/resources/{id_recurso}/archivo` · `POST /activities/{id}/submit` · `GET /activities/{id}/submissions` · `GET /activities/{id}/comments` · `POST /activities/{id}/comments` · `PATCH /activities/{id}/comments/{id_comentario}` · `DELETE /activities/{id}/comments/{id_comentario}` · `DELETE /activities/{id}/evidencias/{id_evidencia}` · `PATCH /activities/{id}/evidencias/{id_evidencia}` · `GET /activities/{id}/evidencias/{id_evidencia}/archivo` |
| Facebook (`/api/facebook`) | `GET /posts` · `GET /pins` · `POST /pins/{post_id}` · `DELETE /pins/{post_id}` |
| Foro (`/api/foro`) | `GET /notificaciones/resumen` · `GET /notificaciones` · `POST /notificaciones/{id}/leida` · `GET /publicaciones` · `GET /etiquetas` · `POST /publicaciones` · `PATCH /publicaciones/{post_id}` · `GET /publicaciones/{post_id}/comentarios` · `POST /publicaciones/{post_id}/comentarios` · `POST /publicaciones/{post_id}/apoyo` · `DELETE /publicaciones/{post_id}/apoyo` |
| Moderación (`/api/foro`) | `POST /reportes/{kind}/{content_id}` · `GET /moderacion/resumen` · `GET /moderacion/reportes` · `GET /moderacion/bandeja` · `GET /moderacion/etiquetas` · `POST /moderacion/etiquetas` · `PATCH /moderacion/etiquetas/{tag_id}` · `DELETE /moderacion/etiquetas/{tag_id}` · `GET /moderacion/contenidos` · `GET /moderacion/{kind}/{content_id}` · `POST /moderacion/{kind}/{content_id}` |
| Reseñas | `GET /resenas` · `POST /resenas` · `GET /admin/resenas` · `PATCH /admin/resenas/{review_id}` |
| Actividades (`/api/v1/actividades`) | `GET /calendario` · `GET /proximas` · `POST /{activity_id}/solicitudes` · `GET /{activity_id}/pago` · `POST /{activity_id}/pago/comprobante` · `GET /{activity_id}/pagos/{patient_id}/comprobante/{version}` · `PATCH /{activity_id}/pagos/{patient_id}` |
| Chatbot (`/api/v1/chat`) | `POST ""` (pregunta + zona horaria) |
| Salud | `GET /health` |

Evidencia de prefijos: `backend/app/modules/autenticacion/routes.py:7`; `calendario/routes.py:15`; `calendario/google_calendar.py:22`; `cloud_jobs.py:8`; `diario/sharing.py:14`; `diario/routes.py:16`; `paciente/routes.py:16`; `talleres/routes.py:13`; `comunidad/routes.py:11`; `comunidad/forum_routes.py:14`; `comunidad/moderation_routes.py:14`; `resenas/routes.py:9`; `actividades/routes.py:14`; `chatbot/routes.py:20`.

### 5.3 Microservicio de agenda

| Prefijo / módulo | Endpoints |
|---|---|
| Disponibilidad y excepciones (inline) | `POST /api/agenda/disponibilidad` · `GET /api/agenda/disponibilidad/{id_especialista}` · `POST /api/agenda/excepciones` · `GET /api/agenda/excepciones` |
| Franjas (`/api/agenda/franjas`) | `POST ""` · `GET ""` · `PUT /{id_franja}` · `DELETE /{id_franja}` |
| Horarios (`/api/agenda/horarios`) | `GET ""` · `GET /propios` |
| Especialistas | `GET /api/agenda/especialistas` |
| Citas | `POST /api/agenda/citas` · `POST /api/agenda/citas/{id_cita}/cancelar` · `GET /api/agenda/citas/{id_cita}/retiro-meet` · `POST /api/agenda/citas/{id_cita}/aceptar` · `GET /api/agenda/citas` · `GET /api/agenda/citas/{id_cita}` · `GET /api/agenda/acceso-virtual` · `GET /api/agenda/citas/{id_cita}/conferencia` |
| Consultorio (`/api/agenda/consultorio`) | `GET ""` · `PUT ""` |
| Contrapropuestas | `GET /api/agenda/citas/{id_cita}/horarios-propuesta` · `POST /api/agenda/citas/{id_cita}/rechazar` · `GET /api/agenda/contrapropuestas` · `POST /api/agenda/contrapropuestas/{id_cita}/aceptar` · `POST /api/agenda/contrapropuestas/{id_cita}/rechazar` |
| Reagendas | `GET /api/agenda/citas/{id_cita}/horarios-reagenda` · `POST /api/agenda/citas/{id_cita}/reagendas` · `GET /api/agenda/reagendas` · `POST /api/agenda/reagendas/{id_reagenda}/aceptar` · `POST /api/agenda/reagendas/{id_reagenda}/rechazar` |
| Cambios de franja | `POST /api/agenda/franjas/{id_franja}/cambios` · `GET /api/agenda/cambios-franja/{id_cambio}` · `GET /api/agenda/franjas/{id_franja}/cambios` · `POST /api/agenda/cambios-franja/{id_cambio}/reagendas` · `POST /api/agenda/cambios-franja/{id_cambio}/descartar` |
| Pagos | `GET /api/agenda/tarifa` · `PUT /api/agenda/tarifa` · `GET /api/agenda/pagos` · `GET /api/agenda/citas/{id_cita}/pago` · `POST /api/agenda/citas/{id_cita}/pago/comprobante` · `GET /api/agenda/citas/{id_cita}/pago/comprobante/{version}` · `PATCH /api/agenda/citas/{id_cita}/pago` |
| Avisos (`/api/agenda/avisos`) | `GET ""` · `PUT ""` |
| Tareas internas | `GET /internal/agenda` |
| Salud | `GET /health` · `GET /health/db` |

### 5.4 Autorización de los endpoints

| Mecanismo | Implementación | Evidencia |
|---|---|---|
| JWT Bearer HS256 | `HTTPBearer(auto_error=False)`; `jwt.decode` exige `exp` y `sub`; TTL de 300 s | `autenticacion/service.py:17,193-212,267-293` |
| Sesión opaca | Cookie `nura_session` HttpOnly, `SameSite=Lax`, `Secure` si HTTPS; hash SHA-256 en `auth_session`; revocación e inactividad de 5 min | `session_cookie.py:5-36`; `service.py:215-264` |
| Rol de usuario | `authenticated_user_id` rechaza administradores; perfil resuelve rol desde `usuario.tipo` | `service.py:296-339` |
| Administrador | `authenticated_admin_id` exige `rol=Admin` y fila en `admins` | `service.py:307-319` |
| Profesional clínica | `professional` exige que la cuenta sea **la única nutrióloga activa** | `diario/sharing.py:17-33` |
| Moderación | Dependencia `moderator` y `require_admin` en rutas | `comunidad/moderation_routes.py:20-26`; `resenas/routes.py:46` |
| Origen de sesión | `require_frontend_origin` valida `Origin` contra `FRONTEND_ORIGIN(S)` | `session_cookie.py:39-49` |
| Límite de peticiones | Cubetas en memoria por identidad (p. ej. 30/min escritura, 10/min reportes, 120/min lectura) | `comunidad/security.py:19-33` |

**Observación de diseño:** los endpoints de autenticación y perfil no llevan prefijo `/api`; conviven en la raíz (`/login`, `/perfil`, `/admin/...`). Los demás módulos usan `/api/v1`, `/api/foro`, `/api/facebook` o `/api/agenda`. Es inconsistente, pero está documentado y el frontend lo respeta.

---

## 6. Verificación de los ocho módulos del alcance

### 6.1 Autenticación, JWT y RBAC — **Implementado**

**Qué existe**
- Registro público de pacientes con validación y hash Argon2id (`autenticacion/service.py:18`; `routes.py:38`).
- Login local, login de administrador y perfil (`routes.py:9-158`).
- JWT de 5 minutos en memoria + cookie HttpOnly opaca para restaurar sesión, renovación por actividad y logout con revocación (`session_cookie.py`; `service.py:190-264`).
- Google Identity Services: configuración, challenge, login, vinculación y desvinculación (`routes.py:158-192`; `google_service.py`).
- Recuperación de contraseña con token de un uso, vencimiento de 20 min, límites persistentes y revocación de sesiones (`recovery.py:31-80`; `docker-init/26-recuperacion-contrasena.sql`).
- Roles `paciente`, `Nutrióloga`, `Psicóloga`, `Admin` derivados de `usuario.tipo` y de la tabla `admins` (`service.py:322-360`).
- Alta/edición de especialistas y contraseña temporal solo por Admin (`routes.py:106-155`; `AdminDashboard.jsx`).

**Límites**
- `AUTH_MODE=demo` permite cuentas de ejemplo y no consulta PostgreSQL (`autenticacion/demo.py`). Es explícito, no un fallback, pero no debe usarse en producción.
- El JWT se firma con `JWT_SECRET`; si está vacío se genera una clave efímera, lo que invalida tokens al reiniciar (README línea 60).
- No hay segundo factor ni bloqueo de cuenta por intentos fallidos; el límite de login no está en `check_rate`.

### 6.2 Agenda, disponibilidad y no superposición — **Implementado (enfocado a nutrición)**

**Qué existe**
- Microservicio FastAPI independiente en el puerto 8001 con su propia base `schedule_db` (`schedule_service/app/main.py`).
- Franjas de disponibilidad con zona horaria, UTC, duración y modalidades; excepciones por fecha (`docker-init/08-schedule_franjas.sql`, `04-schedule_db.sql`).
- Reserva, cancelación, aceptación, contrapropuesta, reagenda y cambios de franja multi-cita (`citas.py`, `contrapropuestas.py`, `reagendas.py`, `cambios_franja.py`).
- Prevención de traslapes en la base: `ex_franja_especialista_sin_traslape`, `ex_cita_especialista_sin_traslape` y `ex_cita_paciente_sin_traslape`, todos `EXCLUDE USING gist` con `btree_gist` (`docker-init/08-schedule_franjas.sql:38`; `docker-init/10-citas_reserva.sql:76,82`).
- Bloqueos pesimistas y workers: `FOR UPDATE`, `FOR UPDATE SKIP LOCKED`, leases de Meet, vencimiento de solicitudes y pagos (`citas.py`, `avisos.py`, `cambios_franja_worker.py`, `retiros_meet.py`).
- Pagos manuales con tarifa por especialista, comprobante privado en PostgreSQL y estados de pago (`pagos.py`; `docker-init/22-schedule_pagos.sql`).
- Avisos por correo con cola y trigger de base (`docker-init/27-schedule-avisos.sql`, `33-schedule-aceptacion-pago.sql`; `avisos.py`).

**Límites**
- El flujo clínico y de expediente es de nutrición; la Psicóloga puede tener citas, pero no expediente ni módulo propio.
- Google Meet en **citas** sí tiene cola y creación real condicionada a credenciales (`google_meet.py`, `meet_queue.py`); en **actividades** el enlace es de demostración (`meetDemo.js`).
- No hay pasarela de pago ni verificación bancaria: la confirmación es manual sobre un archivo válido.
- Los calendarios ocultan las citas de psicología por decisión de producto (README línea 137); no es un fallo técnico, pero reduce el alcance visible.

### 6.3 Expedientes clínicos, notas e historial interdisciplinario — **Parcial**

**Qué existe**
- Expediente nutricional persistente con motivo, antecedentes, objetivo, alergias, hábitos, versión optimista y mediciones antropométricas (`docker-init/11-expediente-paciente.sql`, `13-valoracion-nutricional.sql`; `paciente/routes.py`).
- Notas fechadas con autora, cita opcional, `solicitud` idempotente, borrado lógico y origen de agenda (`docker-init/11`, `24`, `30`).
- Diario compartido de solo lectura para la única nutrióloga activa (`diario/sharing.py`).
- Resumen con IA como borrador editable que requiere aprobación antes de guardarse como nota (`paciente/summary.py`, `SummaryPanel.jsx`).

**Límites**
- No existe expediente psicológico, tabla de notas de psicología ni permisos clínicos separados. `backend/app/modules/psicologo` y `frontend/src/modules/psicologo` contienen solo un `README.md`.
- No existe **panel interdisciplinario**: no hay tabla, endpoint ni vista que comparta información entre nutrición y psicología. El diario se comparte solo con la nutrióloga; una Psicóloga recibe 403 (`diario/sharing.py:29-33`).
- La “firma” de la especialista es el nombre almacenado (`autor_nombre`), no una firma electrónica certificada.
- El README reconoce que la autorización clínica y la IA “no quedan implementadas por esta integración” (línea 163).

### 6.4 Talleres, cursos, fichas, recursos y evidencias — **Implementado**

**Qué existe**
- CRUD de actividades (curso, taller, evento, conferencia) con cupo, modalidad, precio, calendario de sesiones, palabras clave y estado (`talleres/routes.py`; `docker-init/08-talleres.sql`, `19-actividades-tipo-cupos.sql`, `20-actividades-costo-acceso.sql`).
- Inscripción por solicitud con aceptación/rechazo, cupo validado al aceptar y reserva de pago de 48 h (`routes.py:81-92`; `docker-init/14-talleres-solicitudes.sql`, `21-actividades-reserva-pago.sql`).
- Nueve tipos de ficha (`Bienvenida`, `Título`, `Contenido`, `Recurso`, `Nota`, `Actividad`, `Autoevaluación`, `Chat`, `Despedida`), estados Borrador/Activa/Deshabilitada, orden, vista previa y día de activación (`docker-init/15`, `17`, `34`).
- Recursos de apoyo (archivo o enlace) y evidencias con validación de tipo/tamaño, subida a Drive y borrado sin huérfanos (`talleres/drive_service.py`; `routes.py:115-192`).
- Mini chat por ficha `Chat` con permisos de autor/especialista (`docker-init/16-talleres-comentarios.sql`).
- Dossier PDF del curso y exportación a Drive (`docker-init/23-taller-dossier.sql`; `POST /workshops/{id}/dossier`).

**Límites**
- El “historial de ediciones” no es una bitácora de versiones: se eliminaron `tema`/`edicion` (`docker-init/18-talleres-palabras-clave.sql`) y solo quedan marcas de auditoría y el dossier exportado.
- Google Drive puede operar en modo simulado; en ese modo los enlaces y archivos son ficticios (`drive_service.py:10-14,115-132`).
- El enlace de Meet de las sesiones de actividad es una URL de demostración editable, no una reunión creada (`meetDemo.js:1-11`).
- `DELETE /workshops/{id}` y el borrado de fichas dependen de reglas de evidencia; una ficha con evidencias responde 409.

### 6.5 Comunidad, foro y moderación — **Implementado**

**Qué existe**
- Foro persistente con publicaciones, comentarios, apoyos, etiquetas y reportes (`docker-init/19-comunidad-foro.sql`, `26-foro-etiquetas.sql`; `forum_routes.py`, `moderation_routes.py`).
- Revisión previa: publicaciones y comentarios nacen `Pendiente`, la nutrióloga activa aprueba/rechaza u oculta/restaura/retira (`docker-init/20`, `24`, `25`).
- Auditoría en `foro_moderacion_evento` y avisos internos en `foro_notificacion` (`20-foro-moderacion.sql`).
- Reportes con motivos, instantánea del texto y versión reportada (`foro_reporte`).
- Facebook Graph API para publicaciones y hasta tres fijadas globales, con respaldo simulado si no hay token (`comunidad/routes.py`, `service.py`; `docs/FACEBOOK.md`).

**Límites**
- Solo la Nutrióloga activa modera; la Psicóloga no (`ComunidadProfesional.jsx:6-17`).
- El foro es interno, no se publica en Facebook (README línea 123).
- “Testimonios” se retiró; las reseñas de portada/Admin son un flujo distinto (`resena_inicio`), no el RF-17 de testimonios.
- Los avisos del foro son una campana interna con polling de 30 s; no hay push ni correo.

### 6.6 Notificaciones y recordatorios — **Parcial**

**Qué existe**
- Recordatorios de actividades por correo (Gmail SMTP o Resend) con tabla `taller_recordatorio` y tarea interna `GET /internal/recordatorios` (`recordatorios_actividades.py`; `docker-init/25-recordatorios-gmail.sql`; `cloud_jobs.py`).
- Avisos de citas (confirmación, cancelación, cambio, recordatorio, aceptación de pago) con cola `aviso_cita`, trigger y worker (`docker-init/27`, `33`; `avisos.py`).
- Avisos internos del foro (`foro_notificacion`) y del Inicio (solicitudes/pagos) con polling.
- Preferencia de avisos por correo y zona horaria (`preferencia_avisos_cita`).

**Límites**
- No hay campana global, push notifications, WebSocket ni tabla genérica de notificaciones.
- Las preferencias de “Notificaciones y preferencias” del perfil son de ejemplo y no envían nada (README línea 66).
- El envío depende de credenciales SMTP/Resend; sin ellas el correo falla o se omite.
- La tasa de polling (30 s) es la única “tiempo real” del Inicio y del foro.

### 6.7 Integración de IA — **Implementado con salvaguardas / Parcial en chatbot**

**Qué existe**
- Resumen de seguimiento con dos proveedores: Ollama local (`qwen3:4b` o `qwen3:1.7b`) o Groq cloud (`openai/gpt-oss-20b`) (`paciente/summary.py:27-92`; `summary_cloud.py:16-38`).
- Desactivado por defecto (`AI_SUMMARY_ENABLED=false`); solo se habilita si el proveedor está configurado (`summary.py:31-35`).
- Selección de periodo, fuentes (notas y diario), enfoque, límite de registros/caracteres, enmascaramiento básico y aprobación humana antes de guardar (`SummaryPanel.jsx`; README líneas 270-276).
- Chatbot “Nuri” con Gemini (`GEMINI_API_KEY`, modelo por defecto `gemini-3.5-flash-lite`) y respuestas por intenciones; sin clave responde que no puede (`chatbot/ia.py:27-57,123-162`).

**Límites**
- No hay validación de “>95% de precisión” ni evaluación formal del modelo; el README habla de ISO/IEC 42001 “en diseño”.
- El enmascaramiento es básico y no equivale a anonimización (README línea 276).
- El chatbot es conversacional/estático por intenciones; no accede a expedientes ni datos clínicos.
- Si Ollama/Groq/Gemini no están disponibles, la función se degrada; no hay modelo local empaquetado.

### 6.8 APIs externas: Drive, Meet, SMTP y OAuth — **Implementado con condicionantes / Simulado en actividades**

| Integración | Estado real | Evidencia |
|---|---|---|
| Google Drive | `DRIVE_MODE` (`auto`, `real` o `mock`); `auto` sondea y cae a mock | `talleres/drive_service.py:10-14,115-132` |
| Google Meet (citas) | Cola y creación real condicionada; retiros y leases | `schedule_service/app/google_meet.py`, `meet_queue.py`, `retiros_meet.py` |
| Google Meet (actividades) | **Simulado**: URL aleatoria editable | `meetDemo.js:1-11`; README línea 137 |
| Correo | Gmail SMTP o Resend con idempotencia | `mailer.py:1-18`; `recordatorios_actividades.py` |
| Google OAuth login | Identity Services; se activa con `GOOGLE_CLIENT_ID` | `google_service.py`; `docs/GOOGLE_SIGNIN.md` |
| Google Calendar | OAuth por paciente, refresh cifrado (Fernet), sincronización y suscripción `.ics` | `calendario/google_calendar.py`; `docker-init/31-calendario-google.sql` |
| Facebook Graph | Real con token; datos simulados sin token | `comunidad/service.py`; `docs/FACEBOOK.md` |
| IA | Groq/Ollama/Gemini según variables | `summary.py`, `summary_cloud.py`, `chatbot/ia.py` |

**Límites transversales**
- Todas las integraciones externas dependen de variables de entorno y credenciales privadas; el repo no las incluye.
- El modo simulado es deliberado para que la demo no falle, pero implica que una ejecución sin credenciales no prueba la integración real.
- No hay monitoreo, reintentos con backoff exponencial ni alertas de fallos de integración más allá de los workers de agenda.

---

## 7. Pruebas, seguridad, accesibilidad y documentación

### 7.1 Pruebas automatizadas

| Grupo | Cantidad | Ubicación | Naturaleza |
|---|---|---|---|
| Smoke tests HTTP del backend | 14 | `backend/*smoke_test.py` | Arrancan Uvicorn o usan una base temporal; sin framework de testing |
| Pruebas del microservicio de agenda | 44 archivos | `backend/schedule_service/test/` | `test_*.py` unitarios y `pruebas_*_postgres.py` de integración |
| Pruebas de frontend (Node) | 15 `.test.mjs` / `.test.js` | `frontend/tests/` | `node:test` sobre modelos y clientes |
| Pruebas de navegador | 20 `.browser.cjs` | `frontend/tests/` | Playwright (`playwright-core`) contra web y API reales |
| Utilidades de prueba | `preparar_base_test.py`, `seed_demo_test.py`, `facebook_browser_fixture.py` | `backend/` | Crean datos sintéticos en bases `nura_*_test_*` |

**Qué cubren (según nombres y contenido)**
- Autenticación: credenciales inválidas/válidas, JWT ausente/inválido/expirado/falsificado, CORS, perfil protegido, logout (`backend/smoke_test.py`).
- Registro/login persistente, sesión, recuperación y perfil (`postgres_smoke_test.py`, `perfil_smoke_test.py`, `recovery_smoke_test.py`).
- Diario con tres bases temporales, CRUD, aislamiento, reintentos concurrentes (`diary_smoke_test.py`).
- Talleres: 36 pruebas de solicitudes, cupo, fichas, evidencias, recursos, chat, reorden, palabras clave y fallos de Drive (`taller_smoke_test.py`; README línea 87).
- Actividades y pagos (`actividades_smoke_test.py`, `pruebas_fechas_pago.py`).
- Agenda: citas, cancelación, aceptación, contrapropuestas, reagendas, franjas, horarios, pagos, avisos, Meet, cambios de franja y concurrencia (`schedule_service/test/`).
- Frontend: modelos de agenda, calendarios, perfil/transferencia, conteo de diario, foro, etiquetas, moderación, contraste, modo oscuro, panel móvil, sesión persistente, chatbot y fichas (`frontend/tests/`).

**Límites**
- **No hay CI**: no existe `.github/`, pipeline ni comando único que ejecute toda la suite. Solo cinco scripts `test:*` están declarados en `frontend/package.json:11-15`; el resto se ejecuta a mano.
- Las pruebas de navegador requieren `PLAYWRIGHT_MODULE`, `NURA_WEB_URL`, `NURA_API_URL` y `NURA_TEST_PASSWORD` (`frontend/tests/contraste.browser.cjs:4-7`); no son autónomas.
- No se ejecutó ninguna prueba en esta auditoría (análisis estático). Los resultados citados provienen de los archivos y del README, no de una corrida propia.
- No hay pruebas de carga, estrés, penetración ni recuperación ante desastres.

### 7.2 Seguridad

| Control | Estado | Evidencia | Límite |
|---|---|---|---|
| Hash de contraseñas | Argon2id | `autenticacion/service.py:8-18` | Sin política de rotación |
| JWT | HS256, `exp` y `sub` obligatorios, TTL 300 s | `service.py:193-212,267-293` | Secreto efímero si falta `JWT_SECRET` |
| Cookie de sesión | HttpOnly, SameSite=Lax, Secure en HTTPS, hash en BD | `session_cookie.py:15-36` | No hay `__Host-` prefix |
| Revocación | `revocacion_sesion` + `auth_session.revoked_at` | `service.py:253-290` | Depende de consulta por petición |
| CSRF | Validación de `Origin` en endpoints de sesión | `session_cookie.py:39-49` | No hay token CSRF explícito |
| Rate limiting | Cubetas en memoria por identidad | `comunidad/security.py:19-33` | Por proceso; se reinicia y no se comparte entre workers |
| Recuperación | Token de un uso, hash, 20 min, límites 3/h y 60/h global | `recovery.py:42-64` | Requiere correo configurado |
| Carga de archivos | Validación de MIME, extensión, firma y tamaño; bytes en BD | `talleres/routes.py`, `actividades/pagos.py`, `schedule_service/app/pagos.py` | Límites variables por flujo (6/10 MB) |
| Respuestas privadas | `Cache-Control: no-store`; `X-Content-Type-Options: nosniff` en archivos | `diario/sharing.py:10-14`; `pagos.py:27,215` | No se aplica globalmente |
| CORS | Orígenes explícitos, credenciales, métodos y encabezados acotados | `app/main.py:30-36`; `schedule_service/app/main.py:34-43` | Depende de `FRONTEND_ORIGIN(S)` |
| Cabeceras de navegador | `Referrer-Policy` y `Cross-Origin-Opener-Policy` | `vercel.json:59-72`; `frontend/vite.config.js:9-12` | **No hay CSP ni HSTS globales** |
| Secretos | `.env` fuera de Git; `.env.example` sin valores | `backend/.env.example`; `.gitignore` | El repo no incluye credenciales |
| Registro de errores | No registra correo, token ni cuerpo SMTP en recuperación | `recovery.py:27-28` | Cobertura parcial |

**Riesgos objetivos**
1. **Sin CSP/HSTS global**: mitiga XSS de forma parcial; solo el callback de Calendar define CSP (`google_calendar.py:131`).
2. **Rate limit en memoria**: no sirve con múltiples workers o réplicas.
3. **Dependencia de la aplicación para integridad entre bases**: no hay FK entre `auth_db` y `patients_db`/`diary_db`/`schedule_db`.
4. **Modo demo**: `AUTH_MODE=demo` y `demo123` son públicos; el README advierte que no es producción.
5. **Enlaces `.ics`**: el token de suscripción es un `nonce` UUID; quien lo tenga puede leer el calendario (diseño típico de suscripción, pero sin caducidad explícita en la tabla).

### 7.3 Diseño responsivo y accesibilidad

| Aspecto | Evidencia | Estado |
|---|---|---|
| Rejillas responsivas | 36 reglas `@media` en CSS de módulos (`agenda.css`, `profile.css`, `login.css`, `home.css`, `styles.css`) | Implementado |
| Barra inferior móvil | `DashboardLayout.jsx:180-201` | Implementado |
| Panel de día móvil | `components/DetalleDiaMovil.jsx`; `detalleDiaMovil.css` | Implementado |
| Movimiento reducido | `@media (prefers-reduced-motion: reduce)` en `styles.css:214,226,237` | Implementado |
| Alto contraste forzado | `@media (forced-colors: active)` en `styles.css:240` | Implementado |
| Foco y salto de contenido | `#main-content` y foco de `h1` en `App.jsx:39-47`; enlace de salto documentado en `DEVELOPING.md:28` | Implementado |
| Formularios accesibles | `aria-invalid`, `aria-describedby`, `role="status"`, `aria-busy`, `fieldset/legend` | Implementado en registro, diario y admin |
| Diálogos | Foco atrapado, Escape y retorno al disparador (agenda) | Documentado y probado manualmente (`DEVELOPING.md:30`) |
| Contraste | Pruebas `contraste.test.mjs` y `contraste.browser.cjs` | Implementado como verificación puntual |
| Idiomas | `lang="es"` en HTML y correos | Implementado |

**Límites**
- No hay auditoría WCAG completa. `DEVELOPING.md:34` lo declara: falta probar con lectores de pantalla reales (NVDA), navegadores móviles y el resto de subvistas.
- No hay pruebas automáticas de teclado en toda la aplicación, solo en flujos concretos.
- Algunos `aria-label` son escasos fuera de formularios; la semántica depende de HTML nativo.

### 7.4 Documentación

| Grupo | Volumen | Ejemplos |
|---|---|---|
| Documentos raíz | 7 | `README.md`, `DEVELOPING.md`, `DECISIONS.md`, `DESIGN.md`, `contexto-proyecto-nura.md`, `requirements.md`, `tasks.md` |
| Documentación operativa y de módulos | 149 archivos `.md` en `docs/` | `docs/FORO.md`, `docs/FACEBOOK.md`, `docs/GOOGLE_DRIVE.md`, `docs/GOOGLE_SIGNIN.md`, `docs/ARRANQUE_LOCAL_CITAS.md`, `docs/migracion-internet/` |
| Documentos por entrega | 59 subcarpetas en `docs/` (54 de primer nivel) | `requirements.md` + `tasks.md` + `operacion.md` por tema |
| README por módulo/servicio | Backend y frontend | `backend/schedule_service/README.md`, `backend/schedule_service/REQUIREMENTS.md`, `frontend/src/modules/*/README.md` |
| Comentarios en código | Frecuentes en migraciones y servicios | Explican decisiones, riesgos y equivalencias |

**Límites**
- No existe un documento formal de **Enunciado del Alcance**, **IEEE 1016**, **Criterios de Éxito** ni **Plan de Calidad**. `requirements.md` es un historial cronológico de entregas (412 líneas), no un documento único de requisitos.
- La documentación está dispersa por entrega; no hay índice único ni versión consolidada.
- Varias migraciones deben aplicarse a mano y el README lo repite; no hay herramienta de migraciones automática.

---

## 8. Brechas, pendientes y elementos desconectados

| # | Brecha | Evidencia | Impacto |
|---|---|---|---|
| 1 | Módulo de Psicóloga sin pantallas ni lógica clínica | `frontend/src/modules/psicologo/README.md`; `backend/app/modules/psicologo/README.md` | El alcance declara acompañamiento psicológico; solo existen citas y rol |
| 2 | Sin expediente psicológico | No hay tabla ni ruta; `paciente/routes.py` es nutrición | RF-12 incompleto |
| 3 | Sin panel interdisciplinario | No hay tabla, endpoint ni vista | RF-13 no implementado |
| 4 | El diario no aplica la visibilidad “privada” | `diario/routes.py:35-36` ignora `visibilidad`; `public()` siempre devuelve `compartida=True` | RF-05 no implementado; todo se comparte con la nutrióloga |
| 5 | Testimonios retirados | README línea 123; no hay tabla de testimonios | RF-17 no cubierto por el flujo actual |
| 6 | Notificaciones parciales | Sin campana global, push ni tabla genérica; preferencias de perfil de ejemplo | RF de avisos cubierto solo por correo y polling |
| 7 | Meet de actividades simulado | `meetDemo.js:1-11` | RF-11 (encuentros en vivo) no crea reuniones reales desde actividades |
| 8 | `programs_db` sin uso | `docker-init/05-programs_db.sql`; no hay referencias en `backend/app` | Esquema heredado; deuda de limpieza |
| 9 | Cinco servicios `*_service` esqueleto | Solo `main.py`, `database.py`, `__init__.py` | La arquitectura de microservicios está diseñada, no materializada |
| 10 | Integridad referencial entre bases delegada a la app | Sin FK entre `auth_db`, `patients_db`, `diary_db` y `schedule_db` | Riesgo de huérfanos y consistencia |
| 11 | Migraciones manuales y numeración duplicada | 59 archivos; 21 prefijos numéricos repetidos (p. ej. `004`, `005` ×3, `019`, `030`) | Riesgo operativo al aplicar en orden |
| 12 | Sin CI ni suite unificada | No hay `.github/`; solo 5 scripts `test:*` | Regresiones dependen de ejecución manual |
| 13 | Sin CSP/HSTS global | Solo `Referrer-Policy` y `COOP` en `vercel.json` | Superficie XSS/transporte reducida pero no cerrada |
| 14 | IA sin evaluación de precisión | `summary.py`; README habla de ISO/IEC 42001 “en diseño” | No se puede afirmar “>95%” |
| 15 | Portada y galería estáticas | `HomePage.jsx:7-32` | Esperado para demo; no es contenido administrable |
| 16 | Archivos huérfanos de prototipo | `gestionModel.js`, `expedienteModel.js`, `comunidadModel.js`, `diarioModel.js`, `SeccionEnPreparacion.jsx` | Ruido de mantenimiento; no afecta runtime |
| 17 | Perfil de paciente no restaurable por URL | `Dashboard.jsx:39` no incluye “Mi perfil” en `sectionNames` | Enlace directo a perfil no funciona |
| 18 | Admin sin perfil ni chatbot | `AdminDashboard.jsx:200-209` | Funcionalidad asimétrica, no crítica |
| 19 | `legacy/agent-native/` conservado sin ejecutar | README líneas 61-62 | Deuda documentada; no se instala ni compila |
| 20 | MongoDB del stack oficial no se usa | `contexto-proyecto-nura.md:21` vs. esquema 100% PostgreSQL | Decisión de facto no documentada en el IEEE 1016 |

---

## 9. Matriz de trazabilidad

### 9.1 Requisitos funcionales de `contexto-proyecto-nura.md`

| RF | Requisito | Estado real | Evidencia |
|---|---|---|---|
| RF-01 | Registro de pacientes con validaciones y consentimiento | **Parcial**: registro y validaciones sí; no hay consentimiento informado explícito | `autenticacion/routes.py:38`; `RegisterPage.jsx` |
| RF-02 | Login con JWT y OAuth Google | **Implementado** | `service.py`; `google_service.py` |
| RF-03 | RBAC que separe notas de nutrición y psicología | **Parcial**: RBAC existe; no hay notas de psicología que separar | `service.py:296-360`; `diario/sharing.py` |
| RF-04 | Diario emocional/nutricional en ≤3 pasos | **Implementado** | `HungerEmotionsDiary.jsx` |
| RF-05 | Entradas privadas o compartidas con la comunidad | **No implementado**: el servidor ignora la visibilidad y comparte con la nutrióloga | `diario/routes.py:35-36`; `public()` |
| RF-06 | Historial cronológico del diario | **Implementado** | `DiaryHistory.jsx`; `GET /diario` |
| RF-07 | Horarios y modalidades por especialista | **Implementado** | `franjas.py`; `consultorio.py` |
| RF-08 | Reserva/cancelación/reagenda sin traslapes | **Implementado** | `citas.py`; `EXCLUDE USING gist` |
| RF-09 | Talleres con cupo, modalidad, altas/bajas, fichas, recursos y ediciones | **Parcial**: cupo, inscripción/baja, fichas y recursos están implementados; no hay ediciones sucesivas por tema ni historial de ediciones (solo dossier exportado) | `talleres/*`; `docker-init/08-23` |
| RF-10 | Videos pregrabados con inicio <3 s | **Parcial**: recursos embebidos de YouTube; no hay medición de tiempo | `RecursosApoyo.jsx` |
| RF-11 | Talleres/pláticas en vivo con cupo e inscripción | **Parcial**: inscripción y sesiones sí; Meet es demo en actividades | `TallerForm.jsx`; `meetDemo.js` |
| RF-12 | Expediente nutricional y psicológico con notas firmadas | **Parcial**: solo nutrición; firma = nombre | `paciente/routes.py`; `docker-init/11` |
| RF-13 | Panel interdisciplinario | **No implementado** | Sin tablas/endpoints/vistas |
| RF-14 | Resumen IA con 1 clic y aprobación previa | **Implementado con salvaguardas**, sin validación de precisión | `summary.py`; `SummaryPanel.jsx` |
| RF-15 | Foro privado con publicar/comentar/apoyar | **Implementado** | `forum_routes.py`; `docker-init/19` |
| RF-16 | Reportes y panel de moderación | **Implementado** | `moderation_routes.py`; `docker-init/20` |
| RF-17 | Testimonios con aprobación/rechazo | **No implementado** como tal; existen reseñas de portada | `resenas/routes.py`; README línea 123 |

### 9.2 Afirmaciones del README contrastadas con el código

| Afirmación | Verificación |
|---|---|
| “El JWT vive solo en memoria; cookie HttpOnly restaura la sesión” | **Cierto** (`session_cookie.py`; `App.jsx`) |
| “Registro guarda Argon2id” | **Cierto** (`service.py:18`) |
| “Talleres conectados a PostgreSQL con fichas, recursos, evidencias y chat” | **Cierto** (`talleres/routes.py`) |
| “Google Drive real o simulado” | **Cierto** (`drive_service.py`) |
| “Meet de actividades es URL de demostración” | **Cierto** (`meetDemo.js`) |
| “Diario persistente y compartido con la única nutrióloga activa” | **Cierto**, pero siempre compartido (`diario/sharing.py`) |
| “Foro persistente con moderación y auditoría” | **Cierto** (`forum_routes.py`, `moderation_routes.py`) |
| “Resumen IA desactivado por defecto” | **Cierto** (`summary.py:32`) |
| “Psicología fuera de los calendarios” | **Cierto** (`CalendarioInicio.jsx:36-42`) |
| “Servicios separados son estructura inicial” | **Cierto** salvo `schedule_service` |
| “La agenda no tiene citas ficticias de respaldo” | **Cierto**: requiere cuentas y servicio reales |

### 9.3 Documentos base de la materia

| Documento | ¿Presente en el repo? | Casillero |
|---|---|---|
| Enunciado del Alcance | **No** | ☐ Documento base no disponible |
| Diseño de Arquitectura (IEEE 1016) | **No** | ☐ Documento base no disponible |
| Criterios de Éxito | **No** | ☐ Documento base no disponible |
| Plan de Calidad | **No** | ☐ Documento base no disponible |

> No se inventaron criterios. La comparación se hizo contra `README.md`, `contexto-proyecto-nura.md`, `requirements.md`, `DESIGN.md` y `tasks.md`, que son los documentos de alcance y diseño realmente presentes.

---

## 10. Anexo: evidencia, conteos y límites del análisis

### 10.1 Conteos verificados

| Métrica | Valor |
|---|---|
| Archivos de migración | 59 en `backend/migrations/` |
| Scripts de inicialización | 62 en `docker-init/` |
| Bases de datos | 5 |
| Tablas | 57 (32 `auth_db` + 4 `patients_db` + 3 `diary_db` + 13 `schedule_db` + 5 `programs_db`) |
| Rutas HTTP | 175 (168 `@router` + 4 inline + 3 health) |
| Smoke tests backend | 14 |
| Archivos de prueba de agenda | 44 |
| Pruebas frontend | 35 (15 Node + 20 navegador) |
| Documentos `.md` en `docs/` | 149 |
| Módulos de frontend | 8 (2 reservados) |

### 10.2 Comandos de verificación recomendados (no ejecutados aquí)

```powershell
# Frontend
npm --prefix frontend run build
npm --prefix frontend run lint

# Backend (Windows)
cd backend
.\.venv\Scripts\python.exe smoke_test.py

# Talleres sobre base temporal
.\.venv\Scripts\python.exe preparar_base_test.py nura_auth_test_talleres
$env:DB_NAME = "nura_auth_test_talleres"
.\.venv\Scripts\python.exe taller_smoke_test.py

# Agenda
cd backend\schedule_service
..\.venv\Scripts\python.exe -m unittest discover -s test -t . -v
```

### 10.3 Archivos clave para una revisión posterior

| Tema | Archivo |
|---|---|
| Montaje y CORS | `backend/app/main.py` |
| Autenticación y sesión | `backend/app/modules/autenticacion/{service,session_cookie,recovery,google_service}.py` |
| Agenda | `backend/schedule_service/app/{citas,franjas,pagos,avisos,reagendas,contrapropuestas}.py` |
| Esquema | `backend/migrations/*.sql`, `docker-init/*.sql` |
| Talleres | `backend/app/modules/talleres/{routes,service,drive_service}.py` |
| Foro y moderación | `backend/app/modules/comunidad/{forum_routes,moderation_routes,forum_storage}.py` |
| IA | `backend/app/modules/paciente/{summary,summary_cloud}.py`, `backend/app/modules/chatbot/ia.py` |
| Navegación y roles | `frontend/src/App.jsx`, `frontend/src/components/DashboardLayout.jsx` |
| Pruebas | `backend/*smoke_test.py`, `backend/schedule_service/test/`, `frontend/tests/` |

### 10.4 Declaración final

Esta auditoría es **estática y de solo lectura**. No se ejecutó `build`, `lint`, PostgreSQL, Uvicorn ni las suites de prueba; no se crearon bases temporales ni archivos de caché. El único archivo creado es este documento. Las afirmaciones se basan en el código y los SQL presentes en el repositorio al 2 de diciembre de 2026, y pueden variar si una base ya migrada difiere de `docker-init/` o si alguna migración manual no se aplicó.
