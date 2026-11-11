# NURA

## Required stack
Frontend: React + JavaScript (.js/.jsx), Vite and CSS/Tailwind. Backend: Python 3.10+, FastAPI, Uvicorn and PyJWT. Do not reintroduce TypeScript or an Agent-Native/Node application backend. PostgreSQL remains the planned next integration, not a requirement for this local demo.

## Layout
frontend/src/modules/{autenticacion,paciente,nutriologo,psicologo}: UI by domain. Shared API requests live in frontend/src/services. backend/app/modules has the same domains; app/main.py assembles the API and backend/main.py preserves the uvicorn entry point. Read README.md and DEVELOPING.md before changes. Preserve the existing login design and patient dashboard.

## Verification
Run npm --prefix frontend run build and npm --prefix frontend run lint. From backend run .venv/Scripts/python.exe smoke_test.py (Windows) or .venv/bin/python smoke_test.py (Unix); backend/taller_smoke_test.py additionally needs a temporary database whose DB_NAME starts with nura_auth_test_ (create it with backend/preparar_base_test.py). Verify invalid and valid login, protected profile, logout and dashboard navigation in the browser after auth changes.

## Scope and secrets
Demo credentials are public and local-only. Never commit .env, virtual environments, private keys, generated builds or patient data. Keep JWT in memory; validate it server-side. Do not invent clinical features, professional permissions or production readiness. Use develop; do not change main without an explicit request.

## Forma de trabajar
- Haz solo lo que se pide: no añadas funcionalidades por tu cuenta.
- Cambios pequeños y enfocados; no reescribas lo que ya funciona.
- Para nuevas implementaciones, describir primero el producto final y documentar requisitos en `requirements.md`; derivar `tasks.md` de esos requisitos y desarrollar siguiendo ambos. Mantener `MEMORY.md` con estado actual, decisiones tomadas y errores a evitar.
- Al terminar, resume qué has cambiado y cualquier decisión que deba revisar.

## Memoria
- Al empezar, lee `MEMORY.md` de cada microservicio para conocer el estado del proyecto y las decisiones
tomadas.
- Al terminar una tarea, actualízalo: estado actual, decisiones importantes (con su
porqué) y errores a evitar.
- Mantenlo breve (máximo ~50 líneas): resume o elimina lo que ya no aporte.
- Si algo se convierte en una regla permanente, propón moverlo a `AGENTS.md` en lugar de
dejarlo en la memoria.
- No guardes nunca datos sensibles (claves, tokens, datos personales).
