Eno# Arranque local de NURA y del servicio de citas

Guía para ejecutar en Windows/PowerShell el PostgreSQL compartido, la API principal, el servicio independiente de citas, sus workers y el frontend. Los comandos usan `localhost`, PostgreSQL en `5433`, la API principal en `8000`, Agenda en `8001` (o `8002` cuando así lo indique `VITE_AGENDA_URL`) y Vite en `5173`.

## Requisitos

- Docker Desktop iniciado.
- Python 3.10 o posterior, Node.js 22.22 o posterior y npm.
- Acceso a Google autorizado para Meet solo si se probarán citas virtuales reales.
- Ejecutar los pasos desde la raíz del repositorio, salvo cuando se indique otro directorio.

## 1. Preparar las variables locales

Crear los archivos locales si todavía no existen:

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path backend/schedule_service/.env)) { Copy-Item backend/schedule_service/.env.example backend/schedule_service/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

Configurar los `.env` sin subirlos al repositorio:

- `backend/.env`: mantener `AUTH_MODE=postgres`, configurar `DB_HOST=127.0.0.1`, `DB_PORT=5433`, `DB_USER`, `DB_PASSWORD` y el mismo `JWT_SECRET` estable que se usará en la agenda. `FRONTEND_ORIGIN` debe ser `http://localhost:5173`.
- `backend/schedule_service/.env`: usar las mismas credenciales y host/puerto de PostgreSQL, `DB_NAME=schedule_db`, `AUTH_DB_NAME=auth_db`, `PATIENTS_DB_NAME=patients_db`, el mismo `JWT_SECRET`, y `FRONTEND_ORIGIN=http://localhost:5173`. Para Meet, configurar `GOOGLE_MEET_TOKEN` con la ruta absoluta al token OAuth privado.
- `frontend/.env`: `VITE_API_URL=http://localhost:8000` y `VITE_AGENDA_URL` debe apuntar a la instancia de Agenda elegida. En el entorno verificado el 17-11-2026 estaba configurada como `http://localhost:8002`.

La agenda exige cuentas persistentes y JWT compatible; `AUTH_MODE=demo` no sirve para citas. El token OAuth de Meet y los `.env` contienen valores privados: no los copies al repositorio ni los compartas.

## 2. Iniciar PostgreSQL y comprobar el esquema

En una terminal desde la raíz:

```powershell
$env:POSTGRES_USER = "admin"
$env:POSTGRES_PASSWORD = Read-Host "Contraseña local de PostgreSQL"
docker compose up -d postgres
docker compose ps
```

Espera a que `docker compose ps` muestre el contenedor `NURApostgres` en ejecución y a que PostgreSQL acepte conexiones antes de iniciar las APIs. En una instalación nueva, los scripts de `docker-init/` crean las bases y tablas, incluidas `auth_db`, `patients_db` y `schedule_db`.

Si ya existe un volumen de PostgreSQL, `docker-init/` **no vuelve a ejecutarse**. No borres ni recrees el volumen para actualizar. Comprueba que están aplicadas las migraciones que requieren autenticación, citas y pagos (agenda `005`, `007`, `011`–`019`, autenticación `004` y vínculo de paciente `006` en `patients_db`) antes de arrancar; sigue `backend/schedule_service/README.md` y respalda/revisa el destino antes de aplicar migraciones manualmente. No ejecutes scripts a ciegas sobre una base existente.

## 3. Instalar dependencias (primera ejecución o al cambiar requisitos)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install -r schedule_service/requirements.txt
cd ..\frontend
npm.cmd ci
cd ..
```

Si el lanzador `python` no está disponible, crea el entorno con `py -m venv backend/.venv` desde la raíz. No hace falta activar el entorno virtual.

## 4. Arrancar los servicios

Mantén cada proceso en su propia terminal. Para detenerlos usa `Ctrl+C`.

**Terminal 1 — API principal**, desde la raíz:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --env-file .env --host 127.0.0.1 --port 8000
```

**Terminal 2 — API de citas**, desde la raíz:

```powershell
cd backend\schedule_service
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --env-file .env --host 127.0.0.1 --port 8001
```

Si `VITE_AGENDA_URL` apunta a `8002`, inicia Agenda en ese puerto o actualiza la URL para apuntar al `8001` saludable. Normalmente basta con una instancia; en la sesión del 17-11-2026 `8001` ya estaba ocupado, así que se conservó y se añadió `8002`:

```powershell
cd backend\schedule_service
..\.venv\Scripts\python.exe -m uvicorn app.main:app --env-file .env --host 127.0.0.1 --port 8002
```

**Terminal 3 — worker de Meet**, desde la raíz:

```powershell
cd backend\schedule_service
..\.venv\Scripts\python.exe worker_meet.py
```

El worker debe permanecer activo aparte de Uvicorn. Comprueba que `GOOGLE_MEET_TOKEN` apunta a un token autorizado; alternativamente, pásalo explícitamente: `..\.venv\Scripts\python.exe worker_meet.py --token "D:\NURA-secretos\google\token_agenda.json"`. Para procesar un solo lote y salir, añade `--una-vez`; por defecto revisa cada 20 segundos. Este worker también procesa retiros de eventos Meet. No uses citas reales ni crees/borres eventos de Google sin autorización.

**Terminal 4 — worker de vencimientos y cambios de franja**, desde la raíz:

```powershell
cd backend\schedule_service
..\.venv\Scripts\python.exe worker_solicitudes.py
```

Este proceso separado libera solicitudes y pagos vencidos y procesa cambios de franja pendientes. Sin él, algunas solicitudes vencidas pueden seguir reteniendo temporalmente un horario. También admite `--una-vez` y `--intervalo 20`.

**Terminal 5 — frontend**, desde la raíz:

```powershell
cd frontend
npm.cmd run dev
```

Abre <http://localhost:5173>. Para comprobar las APIs: <http://localhost:8000/health>, <http://localhost:8000/docs> y `/docs` en el puerto que use Agenda (`8001` o `8002`).

### Levantamiento verificado el 17-11-2026

En esa sesión no se reinició ni duplicó lo que ya estaba activo: PostgreSQL (`NURApostgres`, puerto `5433`), API principal (`8000`), Agenda (`8001`), Vite (`5173`) y los workers `worker_meet.py` y `worker_solicitudes.py` ya estaban ejecutándose. Se inició únicamente una segunda instancia de Agenda en `8002`, porque Vite ya apuntaba a `http://localhost:8002`:

```powershell
$python = (Resolve-Path 'backend/.venv/Scripts/python.exe').Path
$agendaDir = (Resolve-Path 'backend/schedule_service').Path
Start-Process -FilePath $python `
  -ArgumentList @('-m','uvicorn','app.main:app','--env-file','.env','--host','127.0.0.1','--port','8002') `
  -WorkingDirectory $agendaDir -WindowStyle Hidden
```

Se comprobó `GET /health` en `8000`, `8001` y `8002`; también `GET /health/db` en ambas instancias de Agenda, la conexión PostgreSQL en `5433` y la respuesta `200` de Vite en `http://localhost:5173`. Se verificó en el módulo de agenda que la URL efectiva era `http://localhost:8002`. Vite respondió por `localhost` (IPv6 `::1`); usar `localhost` en el navegador, no asumir que `127.0.0.1:5173` está enlazado.

Antes de repetir el arranque, inspecciona los puertos y procesos. Si un servicio o worker ya está activo, reutilízalo en vez de iniciar otra copia. En particular, `worker_solicitudes.py` procesa vencimientos y cambios de franja; no lo dupliques ni lo detengas sin verificar primero su estado.

## 5. Cuentas y vínculo de paciente

Usa una cuenta persistente en PostgreSQL; el login demo no crea una identidad utilizable por agenda. El paciente debe tener exactamente un registro vinculado en `patients_db`. La guía del servicio documenta el diagnóstico y la vinculación explícita:

```powershell
cd backend\schedule_service
..\.venv\Scripts\python.exe vincular_paciente.py --id-usuario <ID_USUARIO>
```

Ese comando solo diagnostica. Solo si verificaste la cuenta y autorizas crear el vínculo, repítelo agregando `--aplicar`. No elige ni corrige automáticamente vínculos duplicados. La cuenta de especialista también debe existir y estar activa en `auth_db`.

## 6. Comprobación rápida y resolución de problemas

- Si la interfaz no conecta con una API, revisa las dos URLs `VITE_*`, CORS (`FRONTEND_ORIGIN`) y que no haya otro proceso usando los puertos. Confirma que `VITE_AGENDA_URL` coincida con la instancia de Agenda saludable (`8001` o `8002`).
- Un error `503` de agenda suele indicar base inaccesible, migración faltante o `JWT_SECRET` ausente/no coincidente; revisa los `.env` y el esquema requerido.
- Un error por falta de vínculo de paciente requiere revisar el registro en `patients_db`; no se resuelve con `AUTH_MODE=demo`.
- Si una cita virtual sigue en preparación, confirma que el worker Meet está en marcha, que el token sigue autorizado y que su calendario permite Meet. No se debe mostrar un enlace inventado.
- Si el worker de solicitudes está detenido, arráncalo en su terminal para procesar vencimientos.
- No limpies el volumen de Docker ni apliques migraciones sobre una base existente como método de diagnóstico.

Para pruebas automatizadas y el contrato completo de workers, pagos y Meet, consulta [README del servicio de agenda](../backend/schedule_service/README.md) y [configuración de Google Meet](../backend/schedule_service/GOOGLE_MEET.md).
