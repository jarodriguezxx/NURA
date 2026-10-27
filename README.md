# NURA

Demo local de acompañamiento nutricional y psicológico con React + JavaScript, Vite y CSS/Tailwind en frontend; Python + FastAPI, Uvicorn y PyJWT en backend. Conserva el diseño del acceso y el dashboard original.

Requisitos: Python 3.10+ y Node.js 22.22+ con npm. No requiere pnpm ni PostgreSQL para esta demo.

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

Abrir http://localhost:5173. Usuario: **demo@nura.com**. Contraseña: **demo123**. Mantener las dos terminales abiertas. CORS permite exactamente localhost:5173; Vite no cambia silenciosamente de puerto. API: http://localhost:8000/health. Swagger: http://localhost:8000/docs.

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

POST /login valida el usuario demo y entrega JWT de una hora; GET /perfil requiere JWT válido. El dashboard obtiene nombre, correo y rol reales del perfil autenticado. Citas y metas son ejemplos; todavía no hay registros clínicos, agenda persistente, cuentas de profesionales, registro, recuperación de contraseña ni IA. PostgreSQL será la siguiente integración.

Sesión solo en memoria: recargar o cerrar sesión vuelve al acceso. Recordar mi correo guarda únicamente el correo en el navegador. No se guardan contraseñas ni JWT. JWT_SECRET es opcional: vacío genera una clave efímera; definir una clave privada estable en backend/.env para evitar que un reinicio invalide tokens. Las credenciales públicas son exclusivamente para demo local; no desplegar como autenticación de producción.

La migración retira de la ejecución Agent-Native, Nitro, TypeScript y Drizzle. El código previo se conserva en legacy/agent-native/ para referencia; no se instala ni compila. El historial de Git también conserva la versión anterior. No se migran ni borran archivos locales de datos del antiguo framework.

## Comprobaciones

Desde la raíz: npm.cmd run build y npm.cmd run lint.
Desde backend: .\.venv\Scripts\python.exe smoke_test.py.
La prueba HTTP arranca su propia API en un puerto libre y valida health, credenciales incorrectas/correctas, perfil protegido, JWT ausente/inválido/expirado/falsificado y CORS.

## Demo D3

Mostrar /health; intentar contraseña incorrecta; entrar con el usuario demo; recorrer Inicio, Mi perfil, Citas y Seguimiento; mostrar /perfil protegido en Swagger; cerrar sesión. Explicar que React consume FastAPI y JWT protege el perfil, mientras PostgreSQL y los módulos clínicos quedan pendientes.

## Portada pública

/ muestra la portada NURA. /iniciar-sesion abre el formulario existente y /mi-espacio muestra el dashboard tras validar credenciales en FastAPI. /registro muestra el diseño de Crear cuenta: nombre, correo, contraseña y confirmación. Valida campos solo en el navegador y muestra un aviso de vista previa; no envía datos, no guarda información y no crea usuarios. La portada vive en frontend/src/modules/inicio/. La sesión sigue en memoria y se pierde al recargar.

## Logo

El logo original está en imagenes/Logo.png. Su copia pública está en frontend/public/brand/nura-logo.png. BrandLogo.jsx lo comparte entre portada, acceso, aviso de registro y dashboard; también se usa como icono de pestaña. La imagen original se conserva sin modificaciones.

## Docker
1. Copiar env example a env
2. Añadir usuario y contraseña al docker-compose
3. ejecutar "docker compose up -d"
4. ejecutar "fastapi dev app/main.py --port ____" en cada carpeta de microservicio
## PostgreSQL local con Docker

La base local usa `127.0.0.1:5433` para evitar conflictos con PostgreSQL instalado en Windows. Docker Desktop debe estar iniciado. En PowerShell, desde la raiz del proyecto:

```powershell
$env:POSTGRES_USER = "admin"
$env:POSTGRES_PASSWORD = Read-Host "Contrasena de PostgreSQL"
docker compose up -d postgres
docker compose ps
```

Los scripts UTF-8 de `docker-init/` crean las cinco bases y sus tablas solo cuando el volumen esta vacio. El propietario de las tablas de estos scripts es `admin`. No borrar el volumen para actualizar una base existente. Cambiar las variables de entorno no cambia la contrasena de una base ya inicializada.

Los archivos `.env` de cada servicio deben usar `DB_HOST=127.0.0.1`, `DB_PORT=5433`, `DB_USER=admin`, la contrasena local y el nombre de su base. No subir `.env` ni credenciales a Git. Los servicios son una estructura inicial: el registro y el login de la aplicacion aun no persisten usuarios en PostgreSQL. Cada computadora mantiene su propio volumen y sus propios datos.
