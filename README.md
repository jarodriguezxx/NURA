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
- frontend/src/modules/paciente/pages/Dashboard.jsx: Inicio, Mi perfil, Citas y Seguimiento.
- frontend/src/modules/nutriologo y psicologo: módulos reservados.
- frontend/src/services/api.js: peticiones HTTP compartidas.
- backend/app/main.py: montaje de FastAPI y CORS.
- backend/app/modules/autenticacion: rutas, validación y JWT.
- backend/app/modules/paciente, nutriologo y psicologo: módulos reservados.
- backend/main.py: entrada compatible con uvicorn main:app.

## Alcance

POST /registro guarda pacientes en PostgreSQL con contraseñas Argon2id. POST /login valida sus credenciales y entrega JWT de una hora; GET /perfil requiere JWT válido y consulta el usuario guardado. Las cuentas profesionales deben existir previamente en la base; el registro público no asigna esos roles. Citas, metas y datos clínicos de los paneles siguen siendo ejemplos; recuperación de contraseña e IA real están pendientes.

Sesión solo en memoria: recargar o cerrar sesión vuelve al acceso. Recordar mi correo guarda únicamente el correo en el navegador. No se guardan contraseñas ni JWT. JWT_SECRET es opcional: vacío genera una clave efímera; definir una clave privada estable en backend/.env para evitar que un reinicio invalide tokens. Las credenciales públicas son exclusivamente para demo local; no desplegar como autenticación de producción.

La migración retira de la ejecución Agent-Native, Nitro, TypeScript y Drizzle. El código previo se conserva en legacy/agent-native/ para referencia; no se instala ni compila. El historial de Git también conserva la versión anterior. No se migran ni borran archivos locales de datos del antiguo framework.

## Ejecución del perfil: cuentas conectadas y notificaciones

En **Mi perfil** hay dos secciones nuevas de diseño: **Cuentas conectadas**, con tarjetas para Google y correo/calendario marcadas "Próximamente" (OAuth RF-02), y **Notificaciones y preferencias**, con toggles de recordatorios (diario, citas, cohorte, comunidad, cursos) y frecuencia. Las preferencias son de ejemplo: no se envían notificaciones ni se conecta ninguna autorización real.

## Perfil editable, foto, contraseña y eliminación de cuenta

GET /perfil ahora entrega también ocupacion, descripcion, tiene_avatar, creada_con_google, vinculada, pseudonimo, usar_pseudonimo, metas y telefono. POST /perfil/actualizar guarda nombre, ocupación (80), descripción (500), pseudónimo (32), metas (hasta cinco de 120 caracteres) y teléfono celular (opcional; acepta 10 dígitos con o sin separadores y descarta el prefijo +52, se guarda normalizado a dígitos y se muestra como xxx-xxx-xxxx), sin cambiar correo ni rol; los campos no enviados conservan su valor y enviarlos vacíos los borra. POST /perfil/contrasena exige la contraseña actual; POST /perfil/avatar admite PNG, JPG o WebP hasta 6 MB y GET /perfil/avatar entrega los bytes; POST /perfil/avatar/eliminar la quita. POST /perfil/eliminar borra la cuenta con doble confirmación: contraseña actual para cuentas con contraseña y ventana de Google con desafío de un solo uso para las creadas con Google. La migración backend/migrations/002_google_signin.sql y backend/migrations/003_perfil_usuario.sql (o docker-init/07-perfil.sql en volúmenes nuevos) crean usuario_avatar, ocupacion, descripcion, creada_con_google, pseudonimo, usar_pseudonimo, metas y telefono. El pseudónimo y las metas ahora persisten en PostgreSQL y alimentan la comunidad con el alias referido. Verificación: backend/perfil_smoke_test.py sobre una base temporal nura_auth_test_*.

## Comprobaciones

Desde la raíz: npm.cmd run build y npm.cmd run lint.
Desde backend: .\.venv\Scripts\python.exe smoke_test.py.
La prueba HTTP arranca su propia API en un puerto libre y valida health, credenciales incorrectas/correctas, perfil protegido, JWT ausente/inválido/expirado/falsificado y CORS.

## Demo D3

Mostrar /health; intentar contraseña incorrecta; entrar con el usuario demo; recorrer Inicio, Mi perfil, Citas y Seguimiento; mostrar /perfil protegido en Swagger; cerrar sesión. Explicar que React consume FastAPI y JWT protege el perfil, mientras PostgreSQL y los módulos clínicos quedan pendientes.

## Portada pública

/ muestra la portada NURA. /iniciar-sesion abre el formulario existente y /mi-espacio muestra el dashboard tras validar credenciales en FastAPI. /registro muestra el diseño de Crear cuenta: nombre, correo, contraseña y confirmación. Valida campos solo en el navegador y muestra un aviso de vista previa; no envía datos, no guarda información y no crea usuarios. La portada vive en frontend/src/modules/inicio/. La sesión sigue en memoria y se pierde al recargar.

## Agenda del paciente (prototipo local)

Entra con `demo@nura.com / demo123` y selecciona **Mis citas**. La agenda ofrece calendario mensual, vista de lista, detalle, solicitud, reprogramación y cancelación de citas de ejemplo, con los colores de nutrición y psicología. Los horarios disponibles son ilustrativos; se impiden reservas locales en la misma hora y fechas pasadas o de fin de semana.

Los cambios se mantienen al navegar entre secciones de la cuenta, pero se reinician al cerrar sesión o recargar. No hay reservas, avisos ni modificaciones de disponibilidad en el servidor. La confirmación de citas, persistencia y validación de concurrencia requieren integrar el backend y la base de datos.

## Comunidad de cohorte (prototipo local)

En **Comunidad** está el muro privado de la cohorte activa (RF-15): publicaciones de ejemplo con etiquetas, botón de apoyo, comentarios en línea y detalle de cada publicación. El paciente puede escribir y editar sus propias publicaciones (11) y reportar contenido solo como vista deshabilitada (RF-16). En **Testimonios** hay historias publicadas de ejemplo y un formulario de envío que marca el flujo de revisión previa de las especialistas (RF-17). Todo es de ejemplo: los cambios duran mientras navega la cuenta y se reinician al cerrar sesión o recargar; el muro real, los traslapes de moderación y la revisión de testimonios llegan con el backend.

## Mi cohorte: programa unificado (prototipo local)

La sección **Mi cohorte** unifica cohorte y cursos en un solo concepto: cada cohorte (8 a 10 integrantes por 4 semanas, RF-09) integra sus propios cursos, talleres y ritmo. Un paciente puede participar en varias cohortes a la vez, y cada tarjeta muestra el avance de la cohorte, el progreso de lecciones por curso y el próximo encuentro. Al abrirla se ven las actividades de la semana, el detalle de cada curso con reproductor de ejemplo y lecciones con estados ilustrativos (RF-10), y los eventos propios de esa cohorte con vista de detalle de participantes e inscripción de ejemplo (RF-11). El tablero **Mi equipo** mantiene la disponibilidad de la nutrióloga y la psicóloga (13, RF-07); "Agendar con ella" abre el flujo existente de Mis citas. El control real de cupos, la agenda sincronizada y la reproducción de video quedan pendientes del backend.

## Perfil del paciente (prototipo local)

En **Mi perfil**, el paciente puede editar su nombre de presentación, hasta cinco metas de bienestar y una preferencia de pseudónimo. Guardar actualiza la vista, el saludo y el avatar de la sesión; Cancelar descarta el borrador. Correo y rol conservan los datos autenticados y no se pueden editar.

Los cambios solo viven en memoria y se reinician al cerrar sesión o recargar. La preferencia de privacidad es una vista previa: no modifica publicaciones ni permisos reales. La persistencia del perfil y la aplicación de permisos quedan pendientes del backend.

## Diario del paciente (prototipo local)

En **Mi diario** el paciente registra alimentación y emociones en tres pasos, con validaciones y registros privados guardados en PostgreSQL. **Mi historial** consulta los registros propios por fecha y permite ver detalle, editar y eliminar con confirmación. La información permanece al volver a iniciar sesión. La paciente puede autorizar entradas individuales a sus especialistas asignadas desde el detalle del registro. Ver la sección Diario privado con persistencia para las migraciones necesarias.

## Panel profesional (prototipo local)

La vista profesional funciona con credenciales demo (mismo usuario de la API) y subvistas de diseño:

- **Agenda y Citas (30–31):** confirmación y rechazo de citas en memoria, y editor de disponibilidad por franja y modalidad (RF-07/RF-08 solo en diseño).
- **Pacientes:** lista de cuentas reales con búsqueda y orden por citas de PostgreSQL. Cada paciente tiene un expediente único, con Información, Consultas, Notas y Diario autorizado.
- **Resumen con IA (29):** generación de un clic, edición del borrador y aprobación previa antes de guardarlo (RF-14, ISO/IEC 42001 en diseño).
- **Administración (32–37):** pestañas de "Cohortes y cursos" (con asignación cruzada: cada cohorte integra los cursos de su programa, y un curso puede servir a varias cohortes) y "Eventos" con formularios de crear/editar; las listas se actualizan en la sesión, sin persistencia real.
- **Estadísticas por cohorte:** pestañas por cohorte con 6 métricas del grupo (participación, asistencia a citas y talleres, diario, cursos integrados y avance del programa), avance de lecciones por curso y una nota de observación; los valores son ilustrativos y se calcularán en el backend.
- **Comunidad (38–39):** cola de moderación con mantener/ocultar/eliminar (RF-16) y revisión de testimonios antes de publicarlos (RF-17).

Los cambios del panel profesional viven en la sesión activa y se restablecen al cerrar sesión o recargar. Agenda real, traslapes, base de datos y IA quedan para el backend.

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

`POST /registro` crea una cuenta de paciente en `auth_db.public.usuario`; valida nombre, correo y contrasena de 12 a 128 caracteres. Guarda un hash Argon2id, nunca la contrasena original. No admite elegir roles profesionales desde el formulario publico. `POST /login` consulta PostgreSQL y emite un JWT; `GET /perfil` resuelve el usuario y su rol desde la misma base. El frontend conserva la sesion en memoria: recargar requiere volver a iniciar sesion, pero la cuenta permanece guardada. El diario tiene persistencia propia en PostgreSQL; revisar su sección de instalación. Otros paneles todavía pueden mostrar ejemplos.

Para instalaciones existentes, aplicar una vez el indice de correos sin distincion de mayusculas (no borra registros):

```powershell
Get-Content -Raw backend/migrations/001_usuario_correo_normalizado.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1
```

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


## Diario privado con persistencia

El diario del paciente guarda y consulta registros reales en `diary_db.public.diario` usando el backend principal (puerto 8000). No requiere arrancar el esqueleto de `diary_service`. La cuenta autenticada se resuelve contra `patients_db.public.paciente`; si no tiene perfil de paciente, se crea uno al abrir el diario. Una cuenta profesional no puede utilizar estas rutas. Cada entrada puede autorizarse individualmente a una especialista asignada. La especialista consulta las entradas autorizadas desde Diarios compartidos, con acceso de lectura.

Para una base existente, ejecutar una vez desde `backend`: `.\.venv\Scripts\python.exe migrate_diary.py`. Lee las credenciales privadas de `backend/.env` y aplica las migraciones 004 y 007 de especialistas en auth_db, las migraciones 004 y 006 en diary_db y las migraciones 005 y 008 en patients_db, sin borrar registros. Si existen varios pacientes para una cuenta, primero debe revisarse esa relación; la migración no los fusiona. Las instalaciones nuevas incluyen los scripts docker-init/08, 09, 10 y 11. No eliminar el volumen Docker para actualizar.

Opcionalmente definir `PATIENTS_DB_NAME` y `DIARY_DB_NAME` en backend/.env; los valores predeterminados son patients_db y diary_db y comparten DB_HOST, DB_PORT, DB_USER y DB_PASSWORD del backend. MongoDB conserva el alcance del equipo; este módulo utiliza el esquema PostgreSQL ya existente.

Rutas autenticadas: GET /diario (limit y offset), GET /diario/{id}, POST /diario, POST /diario/{id}/editar y POST /diario/{id}/eliminar. Todas filtran por el paciente propietario. POST /diario exige una UUID solicitud para que reintentar el mismo envío no duplique el registro. La fecha lleva zona horaria; la pantalla la convierte a la hora local. La fecha futura se rechaza con un margen de un minuto por diferencias de reloj. Se exige momento del día y alimento; emociones y reflexiones son opcionales, pero seleccionar Otro exige describirlo. La lista carga 50 registros por página. Editar/eliminar requiere propiedad del registro; eliminar pide confirmación dentro de la pantalla.

Prueba aislada: `.\.venv\Scripts\python.exe diary_smoke_test.py`. Crea tres bases temporales con prefijo nura_diary_test_, verifica CRUD, aislamiento entre pacientes, JWT, validaciones y reintentos concurrentes, y retira sus bases al terminar. No escribe en las bases clínicas locales.

Al abrir los permisos de una entrada, NURA relaciona automáticamente a la paciente con la única nutrióloga activa. La paciente autoriza o revoca cada entrada desde su detalle. La relación automática conserva la decisión de la paciente y no concede acceso por sí sola. Si cambia la nutrióloga, se revocan los permisos anteriores y se requiere nueva autorización. Si no hay una nutrióloga activa o hay varias, se muestra un aviso y no se elige una automáticamente. GET /diario/{id}/permisos y POST /diario/{id}/permisos/{especialista} requieren la paciente propietaria. GET /especialista/diario y GET /especialista/diario/{id} comprueban la nutrióloga activa, la relación y el consentimiento vigente. Las autorizaciones conservan fecha de concesión y revocación.

El formulario avisa al abandonar cambios pendientes dentro de NURA y al recargar o cerrar la pestaña. Seguir escribiendo conserva las respuestas en memoria. Un fallo de guardado permite reintentar con el mismo identificador de solicitud. El aviso no sustituye un borrador recuperable después de cerrar el navegador.

## Pacientes y expedientes persistentes

La nutrióloga activa entra en Pacientes para buscar por nombre o correo y ordenar por próxima cita, última consulta registrada o nombre. Las pacientes sin fechas quedan al final. La lista y la pestaña Consultas leen las citas de PostgreSQL mediante SCHEDULE_DB_NAME, cuyo valor predeterminado es schedule_db. El calendario general del panel profesional todavía utiliza sus propios ejemplos.

El expediente conserva su relación en patients_db.paciente.id_expediente. La creación bloquea la fila de la paciente durante la transacción para evitar duplicados. La edición de motivo de consulta y antecedentes exige la versión leída y rechaza una versión desactualizada. Los campos anteriores del expediente permanecen guardados. Los expedientes antiguos sin fecha original muestran Fecha no registrada.

Las notas guardan autora, fecha y una consulta opcional. Las solicitudes repetidas de la misma nota usan una UUID y producen una sola nota. El diario está dentro del expediente y únicamente muestra las entradas de esa paciente autorizadas a la nutrióloga, con filtros por fecha y momento del día. Los controles de acceso se validan en cada petición.

Rutas profesionales disponibles en /docs. GET /pacientes admite q, orden, limit y offset. GET /pacientes/{usuario} abre el expediente. POST /pacientes/{usuario}/expediente crea uno si aún no existe. POST /pacientes/{usuario}/expediente/editar actualiza los campos con control de versión. GET /pacientes/{usuario}/consultas consulta la agenda. GET y POST /pacientes/{usuario}/notas consultan y agregan notas.

El lector de agenda admite el esquema nuevo con fecha_inicio y estados explícitos, y el esquema anterior con fecha_cita, estado_cita y consulta.fecha_consulta. Las citas antiguas se presentan como Registrada porque su booleano no expresa los estados nuevos. El desbloqueo por primera cita confirmada se mantiene pendiente para la fase final de pruebas acordada.

## Resumen de seguimiento con Ollama local

Instala Ollama en el equipo donde corre FastAPI. En PowerShell ejecuta `ollama pull qwen3:4b`. Para usar Ollama solo en local, configura `OLLAMA_NO_CLOUD=1` en las variables de usuario y reinicia Ollama. NURA envía solicitudes únicamente al servidor local.

En `backend/.env`, agrega `AI_SUMMARY_ENABLED=true` y, si hace falta, `OLLAMA_BASE_URL=http://127.0.0.1:11434`. Reinicia FastAPI. Cada compañero usa su propia instalación y modelo descargado. Para un equipo que tarde mucho con el modelo predeterminado, ejecuta `ollama pull qwen3:1.7b` y agrega `OLLAMA_MODEL=qwen3:1.7b` a `backend/.env`. La función está desactivada por defecto.

Como nutrióloga, abre **Pacientes → Ver expediente → Resumen con IA**. Selecciona el periodo, las fuentes y el enfoque. Puedes incluir notas de seguimiento vinculadas a citas y entradas del diario compartidas con la nutrióloga. El borrador usa hasta diez registros en total (hasta cinco por fuente si eliges ambas) y un máximo de 750 caracteres por registro. Revisa el texto y pulsa **Aprobar y guardar** para añadirlo a **Notas**. El modelo recibe texto libre de las fuentes seleccionadas con enmascaramiento básico de datos identificativos, que no equivale a anonimizarlo. Para probar, usa expedientes ficticios.
