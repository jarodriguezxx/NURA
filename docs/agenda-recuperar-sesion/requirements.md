# Agenda disponible ante errores de acceso
- Recuperar una vez las peticiones de Agenda rechazadas con HTTP 401 mediante la cookie vigente, coordinando peticiones simultáneas y la renovación por actividad.
- Propagar el token a la aplicación; no guardar JWT en almacenamiento web ni revivir sesiones vencidas/revocadas. No reintentar 403, 404, 409 ni fallos de red o respuestas inciertas.
- Si la cookie devuelve 401, volver al acceso. Un fallo temporal de red no cierra la sesión.
- Mantener el calendario y navegación disponibles ante errores de carga, sin afirmar que no hay citas cuando la consulta falló.
- Probar recuperación, concurrencia, límites, rechazo de citas y navegador con API sintética; publicar tras las comprobaciones habituales. Sin datos ni correos reales.
