# Desarrollo de NURA

Leer README.md para instalación y ejecución. El frontend usa React con JavaScript y Vite; el backend usa Python, FastAPI y PyJWT. Node se usa como herramienta de frontend, no como backend de la aplicación.

Organizar por módulos autenticacion, paciente, nutriologo y psicologo. Compartir componentes de interfaz en frontend/src/components/ cuando existan y peticiones en frontend/src/services/. En backend, separar routes.py, schemas.py y service.py por módulo conforme crezca. Registrar los routers en backend/app/main.py. Las carpetas de profesionales son reservas documentadas, sin permisos implementados.

La migración conserva el login visual y recupera el dashboard original. Mantener el alcance de demo: usuario en memoria, JWT de una hora y datos de ejemplo claramente marcados. PostgreSQL, registro, recuperación y módulos clínicos requieren trabajo posterior. Recordar correo no significa persistir la sesión.

Validar compilación, lint, backend/smoke_test.py y navegación/login en navegador. No reintroducir las pruebas del antiguo starter Agent-Native: ejercitaban APIs eliminadas. El historial de Git conserva el starter anterior.

## Autenticacion persistente
El registro y login del backend activo ya usan PostgreSQL (ver README). El registro publico solo crea pacientes. Mantener el modo demo explicito para pruebas aisladas; nunca usarlo como fallback si falla PostgreSQL. Los permisos clinicos, MongoDB y la persistencia del resto de modulos siguen fuera de esta integracion.
