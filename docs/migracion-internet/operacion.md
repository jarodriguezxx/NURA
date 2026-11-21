# NURA en internet

La pagina publica es https://nura-phi-orcin.vercel.app. Frontend y dos APIs se publican juntos en Vercel, y los datos activos estan en Neon. No requiere encender esta computadora, Docker, los servidores Python ni Cloudflare para que otras personas entren.

## Publicar cambios

El proyecto NURA del equipo NURA sigue la rama develop. Los cambios subidos a develop generan la publicacion de los tres servicios definidos en el vercel.json de la raiz. No seleccionar frontend como raiz del proyecto: eso deja fuera a las APIs. Revisar el resultado de la compilacion antes de dar un cambio por publicado.

Las credenciales estan en variables del servidor de Vercel. Nunca poner contrasenas o tokens en Git ni en variables VITE_. Preview usa simulacion por defecto; Produccion tiene NURA_CLOUD_JOBS_MODE=enabled.

## Tareas automaticas

Schedules ejecuta nura-agenda y nura-recordatorios cada 30 minutos, horario America/Mazatlan. Hobby agrega una ventana de hasta 15 minutos por ejecucion. No garantiza Meet inmediato ni recordatorios puntuales para sesiones registradas con muy poca anticipacion. El historial de ejecuciones se consulta en el proyecto de Vercel.

Las cuatro tareas locales NURA API local, NURA Agenda local, NURA Meet local y NURA Recordatorios Gmail estan deshabilitadas. No reactivar los emisores locales sobre las bases antiguas: podria duplicar avisos o procesar citas obsoletas. Para desarrollo local mantener bases y procesos separados de Produccion.

## Datos y respaldos

Se conservaron las seis bases y las contrasenas actuales. La agenda activa se llama schedule_db_prueba. Docker permanece como copia anterior al corte; los datos creados despues del corte viven en Neon. Los respaldos privados del corte estan bajo %USERPROFILE%\NURA-secretos\backups\corte-final-*. No subirlos a Git ni enviarlos al chat.

No restaurar Docker sobre Neon ni volver a desplegar una version que apunte a tuneles. Un retroceso de codigo debe conservar las conexiones a Neon y utilizar una version de la configuracion de nube verificada. Respaldar antes de cualquier cambio de esquema.

## Limites y pendientes

- Archivos en la nube: hasta 4 MiB; el limite se valida en navegador y servidor.
- Los planes gratuitos tienen cuotas de uso; no se contrataron planes de pago.
- Drive no tiene autorizacion real configurada: subida de materiales a Google Drive pendiente.
- El resumen IA dependia de Ollama local y esta deshabilitado en la nube.
- La configuracion y preparacion del acceso Google responden; el usuario debe completar un inicio Google interactivo para verificar su cuenta y consentimiento.
- Los procesadores de recordatorios/Meet fueron invocados correctamente sin pendientes; la entrega de un nuevo correo y la creacion de un nuevo enlace se comprueban con una sesion real posterior.
