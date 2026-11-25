# Tareas: sesión persistente con inactividad de 5 minutos

Derivado de [requirements.md](requirements.md). Mantener el JWT de acceso en
memoria y no alterar el diseño del login ni los paneles.

## Implementación

- [x] Añadir migración aditiva para sesiones opacas (hash, cuenta, actividad y revocación).
- [x] Crear/restaurar/renovar/revocar sesiones desde autenticación; cookie HttpOnly
  y JWT de acceso con TTL de 5 minutos.
- [x] Validar `sid`, inactividad y revocación también en la API de Agenda.
- [x] Restaurar sesión al cargar la aplicación sin parpadeo de login; conservar
  la ruta y el rol después de refrescar.
- [x] Conservar en URL la sección activa de cada dashboard; validar valor por rol
  y sincronizar selección con atrás/adelante.
- [x] Enviar renovaciones limitadas solo ante interacción del usuario; expirar
  sesión local y redirigir al acceso al cumplir 5 minutos.
- [x] Integrar login de contraseña, Admin, Google y modo demo; logout revoca
  también en servidor.

## Verificación y cierre

- [x] Añadir pruebas de restauración, inactividad >5 min, cookie, origen, logout
  y persistencia tras reinicio con PostgreSQL aislado.
- [x] Ejecutar smoke backend, lint y build.
- [x] Verificar en navegador login PostgreSQL, refresh, cookie y logout con cuenta
  sintética sobre una base temporal; la expiración >5 minutos se comprobó en la
  API aislada adelantando el reloj persistido, sin esperar cinco minutos reales.
- [x] Confirmar que el JWT no se persiste en almacenamiento web (la restauración
  vuelve a obtenerlo desde el backend).
- [x] Verificar en navegador que paciente recupera su sección activa tras recarga
  y que atrás/adelante restaura la selección; los tres dashboards validan sus opciones.
- [x] Documentar la migración y actualizar `MEMORY.md`; no aplicar cambios a Neon
  sin autorización explícita.

Nota de operación: 029 se probó en bases temporales `nura_auth_test_*` (retiradas)
y después se aplicó, con autorización, a `auth_db` local tras backup restaurable.
Neon se actualizó el 25 nov para la publicación solicitada, tras snapshot completo restaurado/ensayado y comprobación HTTPS de sesión/logout en API y Agenda. Otras instalaciones deben respaldar y validar su destino
antes de ejecutar la migración.
