# Recuperacion y avisos de citas

## Uso

- Acceso -> Olvidaste tu contrasena -> escribir correo. Respuesta generica; revisar entrada y spam. Maximo 3 solicitudes por correo/hora, separadas por un minuto; limite global de 60/hora.
- El enlace abre /restablecer-contrasena con el token en el fragmento. Se retira del historial y se conserva solo en memoria de esa pantalla. Dura 20 minutos, es de un solo uso, se invalida con una nueva solicitud o con un cambio de contrasena. Pedir un enlace no cambia la contrasena.
- La nueva contrasena debe tener 12-128 caracteres. Se conserva Google. Al completar la recuperacion se invalidan las sesiones anteriores de esa cuenta tanto en API principal como Agenda; hay que volver a iniciar sesion.
- Agenda de la paciente -> Preferencias de avisos -> Recibir avisos de mis citas por correo -> Guardar preferencias. La opcion se guarda con su usuario autenticado, sin aceptar IDs de otra cuenta.
- Se notifica confirmacion real, cancelacion y cambio aceptado. Una cita virtual en preparacion no se comunica como confirmada. Una reagenda aceptada produce cambio desde la nueva cita, sin cancelacion contradictoria de la anterior.
- Un recordatorio por cita confirmada durante las 24 horas previas, separado al menos una hora de una confirmacion/cambio reciente para no mandar dos correos seguidos.
- Los correos contienen horario con zona y modalidad; Ver en NURA abre la cita despues del inicio de sesion. No contienen notas, comprobantes ni enlaces de Meet.

## Instalacion

Respaldar auth_db y la base activa de Agenda antes de aplicar. Desde backend:

```powershell
.\.venv\Scripts\python.exe migrate_avisos_recuperacion.py
.\.venv\Scripts\python.exe migrate_avisos_recuperacion.py --apply
```

El primer comando solo comprueba. Lee backend/.env; si no existe SCHEDULE_DB_NAME, indicar --schedule-db con la base correcta. Para una conexion privada externa se admite --env-file y nombres --auth-db/--schedule-db explicitos. No pegar conexiones en el chat ni en argumentos de terminal.

Migraciones: 023_recuperacion_contrasena.sql en auth_db; 024_schedule_avisos.sql en Agenda. Bootstrap Docker: 26 y 27. Son aditivas y repetibles; no cambian contrasenas ni citas existentes y no encolan confirmaciones antiguas.

Reiniciar las dos APIs despues de instalar el codigo. La recuperacion reutiliza la configuracion privada de correo existente. El origen NURA_RECORDATORIOS_URL determina los enlaces; debe ser el origen del frontend publicado (o http://localhost:5173 para pruebas locales de correo).

Avisos de citas usa GMAIL_USER/GMAIL_APP_PASSWORD y el programador nura-agenda existente. No se crea una tarea local de envio: los emisores locales siguen deshabilitados. La publicacion se realiza al subir develop, despues de comprobar las migraciones en la base de destino.

## Entrega y revision

El estado revision se persiste antes de SMTP: un corte incierto no provoca un segundo envio. Los registros pendientes se reclaman con FOR UPDATE SKIP LOCKED; cada evento y recordatorio tiene una clave unica. Fallos de configuracion no consumen avisos y un fallo del modulo de correo no detiene Meet. El resultado del procesador incluye revision_pendientes; revisar el proveedor antes de reencolar manualmente para no duplicar un correo aceptado.

Schedules conserva cada 30 minutos y la demora del plan gratuito. Ocho avisos como maximo por pasada; una cola grande puede tardar mas. Las preferencias afectan a citas, no a cursos. No se envio ningun correo adicional ni se cambio ninguna contrasena real durante estas pruebas.

## Verificacion

- 165 pruebas Python de Agenda aprobadas, incluyendo PostgreSQL aislado: transiciones, reagenda, recordatorio, destinatario por vinculo, preferencia persistente, concurrencia y resultado SMTP incierto.
- 6 pruebas PostgreSQL de recuperacion: respuestas genericas, limites, vigencia, invalidacion, concurrencia, cuentas usuario/admin y revocacion de sesiones anteriores.
- 25 pruebas de cursos; pruebas de Actividades/pagos, recordatorios existentes y cloud aprobadas.
- Frontend: lint/build y 8 pruebas Node aprobados. Navegador movil conectado a una API y PostgreSQL temporales: solicitar enlace, confirmacion de contrasena, nuevo login y rechazo de token utilizado, con correo capturado localmente. Otro recorrido movil con datos simulados comprobo el enlace a la cita tras login y la preferencia guardada/recargada.
- Migraciones 023/024 aplicadas en local y Neon despues de respaldos privados validados. La publicacion de codigo se sigue en Vercel desde develop.
