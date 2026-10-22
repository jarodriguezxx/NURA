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

## Agenda del paciente (prototipo local)

Entra con `demo@nura.com / demo123` y selecciona **Mis citas**. La agenda ofrece calendario mensual, vista de lista, detalle, solicitud, reprogramación y cancelación de citas de ejemplo, con los colores de nutrición y psicología. Los horarios disponibles son ilustrativos; se impiden reservas locales en la misma hora y fechas pasadas o de fin de semana.

Los cambios se mantienen al navegar entre secciones de la cuenta, pero se reinician al cerrar sesión o recargar. No hay reservas, avisos ni modificaciones de disponibilidad en el servidor. La confirmación de citas, persistencia y validación de concurrencia requieren integrar el backend y la base de datos.

## Perfil del paciente (prototipo local)

En **Mi perfil**, el paciente puede editar su nombre de presentación, hasta cinco metas de bienestar y una preferencia de pseudónimo. Guardar actualiza la vista, el saludo y el avatar de la sesión; Cancelar descarta el borrador. Correo y rol conservan los datos autenticados y no se pueden editar.

Los cambios solo viven en memoria y se reinician al cerrar sesión o recargar. La preferencia de privacidad es una vista previa: no modifica publicaciones ni permisos reales. La persistencia del perfil y la aplicación de permisos quedan pendientes del backend.

## Logo

El logo original está en imagenes/Logo.png. Su copia pública está en frontend/public/brand/nura-logo.png. BrandLogo.jsx lo comparte entre portada, acceso, aviso de registro y dashboard; también se usa como icono de pestaña. La imagen original se conserva sin modificaciones.
