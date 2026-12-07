# Sesiones por pestana

- Permitir paciente y profesional en pestanas del mismo navegador sin sustituir la identidad al renovar, recargar o cerrar una sesion.
- Cookie HttpOnly propia por contexto de pestana UUID; el UUID no autentica ni contiene credenciales. Solo el servidor valida cookies, sesiones, roles y permisos.
- Guardar solo UUID no secreto en sessionStorage; JWT sigue exclusivamente en memoria. Nuevo login cambia contexto para separar tambien pestanas duplicadas.
- Contexto invalido o cookie ausente no recupera otra cuenta. Mantener cliente anterior sin cabecera, CORS limitado, expiracion y revocacion. Sin migracion.
