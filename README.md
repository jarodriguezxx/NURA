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

Mostrar /health; intentar contraseña incorrecta; entrar con el usuario demo; recorrer Inicio y Mi perfil; mostrar /perfil protegido en Swagger; cerrar sesión. La agenda no tiene citas ficticias como respaldo: para operarla se necesitan cuentas persistentes, vínculos y el servicio independiente. Los demás módulos clínicos siguen fuera del alcance de la agenda.

## Portada pública

/ muestra la portada NURA. /iniciar-sesion abre el formulario existente y /mi-espacio muestra el dashboard tras validar credenciales en FastAPI. /registro muestra el diseño de Crear cuenta: nombre, correo, contraseña y confirmación. Valida campos solo en el navegador y muestra un aviso de vista previa; no envía datos, no guarda información y no crea usuarios. La portada vive en frontend/src/modules/inicio/. La sesión sigue en memoria y se pierde al recargar.

## Agenda del paciente (etapa 2A)

Con una cuenta persistente de paciente vinculada, **Mis citas** consulta el catálogo de especialistas activas, bloques reales y hasta 100 citas recientes (también pasadas). Se puede reservar un bloque disponible, ver el estado y obtener un enlace de Meet únicamente cuando una cita virtual propia esté confirmada y vigente. La fecha, duración, modalidad y zona corresponden a la API; no se prohíben fines de semana por defecto.

Para arrancar esta función, mantener PostgreSQL migrado, la API principal y `backend/schedule_service` activos. Compartir `JWT_SECRET` estable en ambas APIs y configurar `VITE_AGENDA_URL` (por defecto `http://localhost:8001`) y `FRONTEND_ORIGIN` (por defecto `http://localhost:5173`). La API controla las reservas concurrentes; el worker separado prepara enlaces de Meet. No hay notificaciones, cancelación ni reagendamiento. `AUTH_MODE=demo` no crea identidades persistentes de agenda. Consultar [operación y pruebas del servicio](backend/schedule_service/README.md).

## Comunidad de cohorte (prototipo local)

En **Comunidad** está el muro privado de la cohorte activa (RF-15): publicaciones de ejemplo con etiquetas, botón de apoyo, comentarios en línea y detalle de cada publicación. El paciente puede escribir y editar sus propias publicaciones (11) y reportar contenido solo como vista deshabilitada (RF-16). En **Testimonios** hay historias publicadas de ejemplo y un formulario de envío que marca el flujo de revisión previa de las especialistas (RF-17). Todo es de ejemplo: los cambios duran mientras navega la cuenta y se reinician al cerrar sesión o recargar; el muro real, los traslapes de moderación y la revisión de testimonios llegan con el backend.

## Mi cohorte: programa unificado (prototipo local)

La sección **Mi cohorte** unifica cohorte y cursos en un solo concepto: cada cohorte (8 a 10 integrantes por 4 semanas, RF-09) integra sus propios cursos, talleres y ritmo. Un paciente puede participar en varias cohortes a la vez, y cada tarjeta muestra el avance de la cohorte, el progreso de lecciones por curso y el próximo encuentro. Al abrirla se ven las actividades de la semana, el detalle de cada curso con reproductor de ejemplo y lecciones con estados ilustrativos (RF-10), y los eventos propios de esa cohorte con vista de detalle de participantes e inscripción de ejemplo (RF-11). El tablero **Mi equipo** sigue siendo ilustrativo; «Ver especialistas y horarios» abre el selector general de Mis citas, sin asignar una especialista del ejemplo al paciente. El control real de cupos y la reproducción de video quedan pendientes.

## Perfil del paciente (prototipo local)

En **Mi perfil**, el paciente puede editar su nombre de presentación, hasta cinco metas de bienestar y una preferencia de pseudónimo. Guardar actualiza la vista, el saludo y el avatar de la sesión; Cancelar descarta el borrador. Correo y rol conservan los datos autenticados y no se pueden editar.

Los cambios solo viven en memoria y se reinician al cerrar sesión o recargar. La preferencia de privacidad es una vista previa: no modifica publicaciones ni permisos reales. La persistencia del perfil y la aplicación de permisos quedan pendientes del backend.

## Diario del paciente (prototipo local)

En **Mi diario** el paciente registra su alimentación y emociones en 3 pasos (contexto y alimento; antes y durante la comida; después de comer), con barra de progreso, opción de visibilidad (privada o compartir con la cohorte, RF-04/RF-05) y una pantalla de cierre amable. **Mi historial** muestra los registros por fecha con detalle completo. El guardado es de ejemplo: los cambios duran mientras navega la cuenta y se reinician al cerrar sesión o recargar. El compartir en el muro de cohorte y la edición/eliminación de registros quedan pendientes para la comunidad y el backend.

## Panel profesional (agenda conectada; otras vistas de ejemplo)

La agenda profesional exige una cuenta de especialista persistente y activa; las otras subvistas conservan sus prototipos locales:

- **Agenda y Citas (30–31):** consulta de citas propias con nombre del paciente, registro de franjas concretas o repetidas y configuración de modalidad/consultorio de franjas sin citas vigentes. No permite aprobar, rechazar, reagendar ni eliminar franjas.
- **Pacientes y expedientes (23–28):** lista navegable; el expediente abre con resumen, diario autorizado (25), notas nutricionales y psicológicas fechadas y firmadas (RF-12) con resguardo por rol (RBAC, RF-03), y panel interdisciplinario con notas compartidas (RF-13).
- **Resumen con IA (29):** generación de un clic, edición del borrador y aprobación previa antes de guardarlo (RF-14, ISO/IEC 42001 en diseño).
- **Administración (32–37):** pestañas de "Cohortes y cursos" (con asignación cruzada: cada cohorte integra los cursos de su programa, y un curso puede servir a varias cohortes) y "Eventos" con formularios de crear/editar; las listas se actualizan en la sesión, sin persistencia real.
- **Estadísticas por cohorte:** pestañas por cohorte con 6 métricas del grupo (participación, asistencia a citas y talleres, diario, cursos integrados y avance del programa), avance de lecciones por curso y una nota de observación; los valores son ilustrativos y se calcularán en el backend.
- **Comunidad (38–39):** cola de moderación con mantener/ocultar/eliminar (RF-16) y revisión de testimonios antes de publicarlos (RF-17).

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

`POST /registro` crea una cuenta de paciente en `auth_db.public.usuario`; valida nombre, correo y contrasena de 12 a 128 caracteres. Guarda un hash Argon2id, nunca la contrasena original. No admite elegir roles profesionales desde el formulario publico. `POST /login` consulta PostgreSQL y emite un JWT; `GET /perfil` resuelve el usuario y su rol desde la misma base. El frontend conserva la sesion en memoria: recargar requiere volver a iniciar sesion, pero la cuenta permanece guardada. Los datos de citas, diario y demas paneles siguen siendo ejemplos.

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
