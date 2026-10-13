# NURA
Plataforma web de acompañamiento nutricional y psicológico para la gestión de pacientes, eventos, comunidad, seguimiento e IA.

## Demo técnica mínima

React + JavaScript (Vite), Python + FastAPI y autenticación JWT.
Usuario en memoria: **demo@nura.com / demo123**.
Perfil protegido: **Mariana López**, rol **Paciente**.
No hay persistencia ni datos clínicos; PostgreSQL será la siguiente integración.

Requisitos: Python 3.10 o superior y Node.js 22.12 o superior con npm.
Usa dos terminales desde la carpeta del repositorio.

### Backend — terminal 1 (PowerShell, Windows)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --env-file .env --host 127.0.0.1 --port 8000
```

En macOS/Linux:

```sh
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env
.venv/bin/python -m uvicorn main:app --reload --env-file .env --host 127.0.0.1 --port 8000
```

API: http://localhost:8000/health. Documentación interactiva: http://localhost:8000/docs.
No es necesario activar el entorno virtual.
`JWT_SECRET` es opcional: vacío genera una clave aleatoria al arrancar.
Para conservar sesiones entre reinicios, genera una clave local y ponla en `backend/.env`:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
```

La clave y los archivos `.env` nunca se suben a Git.
El JWT vence en una hora. Esta autenticación con credenciales públicas es exclusivamente para la demo local.

### Frontend — terminal 2 (PowerShell, Windows)

```powershell
cd frontend
Copy-Item .env.example .env
npm ci
npm run dev -- --host localhost --port 5173 --strictPort
```

En macOS/Linux sustituye `Copy-Item .env.example .env` por `cp .env.example .env`.
Abre **http://localhost:5173** e inicia sesión con el usuario demo.
CORS permite exactamente ese origen. Si el puerto está ocupado, libera el 5173.
La sesión se mantiene solo en memoria durante la carga de la página.
Cerrar sesión o recargar vuelve al login.

### Comprobación básica

```powershell
cd frontend
npm run build
npm run lint
```

En otra terminal, con el backend encendido:

```powershell
Invoke-RestMethod http://localhost:8000/health
$login = Invoke-RestMethod http://localhost:8000/login -Method Post -ContentType 'application/json' -Body '{"correo":"demo@nura.com","password":"demo123"}'
Invoke-RestMethod http://localhost:8000/perfil -Headers @{Authorization = "Bearer $($login.access_token)"}
```

`GET /health` devuelve estado `ok`; `POST /login` entrega `access_token` y
`token_type: bearer`; `GET /perfil` devuelve el perfil solo con JWT válido.
Credenciales incorrectas, token inválido, expirado o ausente reciben **401**.
El dashboard confirma React, respuesta real de FastAPI y autorización de /perfil.

Prueba HTTP automatizada (desde backend; inicia y detiene su propia API en un puerto libre):

```powershell
.\.venv\Scripts\python.exe smoke_test.py
```

En macOS/Linux: `.venv/bin/python smoke_test.py`.

## Demo D3

Guion breve para una presentación de 10 minutos:

1. **0–2 min:** presentar NURA y el alcance: comprobar viabilidad de React + FastAPI + JWT.
2. **2–3 min:** abrir /health o /docs y mostrar que FastAPI está activo.
3. **3–5 min:** intentar contraseña incorrecta; después entrar con demo@nura.com / demo123.
4. **5–7 min:** mostrar Mariana López, Paciente y las tres comprobaciones del dashboard.
5. **7–9 min:** explicar: React envía el login, FastAPI firma un JWT y /perfil valida su firma y vencimiento. Mostrar 401 sin token desde /docs.
6. **9–10 min:** cerrar sesión y explicar la siguiente integración: PostgreSQL, usuarios persistentes y contraseñas con hash.

No se incluyen foros, expedientes, IA ni despliegue. Mantener esta demo local.
