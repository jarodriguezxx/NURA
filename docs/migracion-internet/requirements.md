# NURA sin tuneles temporales

- Planes gratuitos: Vercel Hobby y Neon Free; no habilitar facturacion de pago.
- Conservar el frontend y separar sus dos APIs Python mediante Vercel Services (beta).
- Mantener las bases y relaciones existentes; la agenda activa usa schedule_db_prueba, no schedule_db.
- Respaldar y verificar datos antes de copiar; no borrar Docker ni sobrescribir bases ajenas.
- PostgreSQL por TLS y conexion directa: Meet conserva un advisory lock de sesion entre llamadas a Google.
- Credenciales solo en archivos privados y variables cifradas del servidor, nunca VITE_ ni Git.
- Meet, vencimientos y recordatorios usan Vercel Schedules cada 30 minutos (beta, Hobby), con autenticacion CRON_SECRET y demora adicional de hasta 15 minutos por ejecucion.
- No ejecutar procesos infinitos ni almacenar tokens en el filesystem efimero del servidor.
- Probar una publicacion previa con acceso, permisos, diarios, actividades, archivos, pagos, Meet y correo antes del cambio.
- Ollama local no migra automaticamente: el resumen con IA requiere una decision separada y no debe prometerse como disponible en la nube.
- Respetar el limite de cuerpo HTTP del proveedor y documentar cualquier ajuste de archivos antes de activar.
- Durante el cambio, detener los emisores locales y evitar escrituras concurrentes para no duplicar correos o perder cambios.

## Ajustes de publicacion

- NURA_UPLOAD_MAX_MB=4 y VITE_UPLOAD_MAX_MB=4 aplican solo a la nube: archivos de hasta 4 MiB con validacion y mensajes coherentes; local mantiene 10 MiB y avatar 6 MiB.
- La configuracion privada se autorizo para Preview y, posteriormente, para Produccion y el corte a Neon. El usuario pidio conservar las contrasenas actuales, incluidas las de demostracion.
- La copia incluye las seis bases: auth_db, patients_db, diary_db, programs_db, schedule_db y schedule_db_prueba (agenda activa).

## Programacion aceptada

- El usuario eligio mantener todo en Vercel y acepto la demora. Dos tareas cada 30 minutos: recordatorios y procesamiento finito de Agenda/Meet.
- Usar Schedules, no la opcion antigua crons (Hobby solo permite crons diarios). Dos tareas representan hasta 2976 ejecuciones en 31 dias, sin incluir pruebas manuales, frente al limite Hobby de 5000 ejecuciones por periodo.
- Preview debe simular aunque el programador no incluya ?simular=true. Solo NURA_CLOUD_JOBS_MODE=enabled permite efectos reales; por defecto simulation. Nunca habilitar ambas instalaciones emisoras sobre copias divergentes.
- Comprobar la entrega real del programador con CRON_SECRET y mantener produccion sin cambios hasta completar el corte. La programacion gratuita no garantiza preparacion inmediata de Meet ni la entrega puntual de recordatorios de sesiones creadas con poca anticipacion.
