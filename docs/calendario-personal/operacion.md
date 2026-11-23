# Calendario personal (suscripcion iCalendar)

## Activar
Paciente -> Mi perfil -> Cuentas conectadas -> Correo y calendario -> Activar calendario personal. Copiar el enlace privado y suscribirse desde el calendario externo. Google Calendar requiere navegador de computadora: Otros calendarios -> + -> Desde URL -> Anadir calendario; luego se ve en el telefono de la misma cuenta. Apple Calendar acepta calendarios de suscripcion y Outlook ofrece Suscribirse desde la web. Importar un archivo NO mantiene actualizaciones. NURA no puede confirmar que el proveedor haya agregado el enlace; la etiqueta correcta es Enlace activo.

La frecuencia de actualizacion la decide el proveedor; no es sincronizacion inmediata. NURA sigue siendo la fuente para cambios recientes. Los recordatorios por correo siguen su configuracion propia. Esta version incluye citas, no sesiones de cursos/talleres.

## Privacidad y revocacion
Cada paciente tiene una version aleatoria UUID y una firma HMAC SHA256 con proposito separado derivada de JWT_SECRET. La base no almacena JWT ni el token completo del enlace. Mantener JWT_SECRET estable; cambiarlo invalida enlaces previos y sesiones. El enlace equivale a permiso de lectura de las fechas y modalidad: no publicarlo ni guardarlo en Git, logs manuales o localStorage. La plataforma y el proveedor de calendario reciben esa URL al consultarla.

Solo se publican Cita en NURA, fechas UTC, modalidad y un enlace al detalle que exige sesion NURA. Sin nombres, notas, correo, pagos, sede ni enlace Meet. La identidad pasa de usuario en auth_db a paciente en patients_db; la consulta de Agenda usa ese id_paciente, nunca el id_usuario. Las alternativas de reagenda no aceptadas y pagos pendientes se excluyen. Las cancelaciones con confirmacion previa se publican como CANCELLED con UID estable.

Desactivar invalida las consultas futuras al enlace. Reactivar crea otro enlace; hay que sustituir la suscripcion externa. Las copias que el proveedor ya almaceno no se borran al desactivar: eliminarlas tambien en el calendario personal. Eliminar la cuenta NURA retira su suscripcion por FK.

## Instalacion
Aplicar backend/migrations/026_calendario_personal.sql en auth_db tras respaldo. Docker nuevo ejecuta 29-calendario-personal.sql. No hay cambios en citas existentes ni en agenda/Drive. Se aplico local y Neon el 22 nov 2026; respaldos privados verificados en NURA-secretos/backups/calendario-* y registro privado calendario-migracion.json. Las suscripciones empiezan vacias/inactivas: cada paciente decide activarlas.

NURA_CALENDARIO_API_URL debe ser la base publica del API, sin slash final (Produccion: https://nura-phi-orcin.vercel.app/backend). En local el valor por defecto es http://localhost:8000 y no es accesible a Google; para suscripcion externa usar la pagina publicada. NURA_RECORDATORIOS_URL define el enlace al detalle en la web. No hace falta otra clave ni permisos de Google.

## API y pruebas
GET/POST/DELETE /perfil/calendario requieren JWT de paciente. POST es idempotente si ya esta activo. GET /calendario/suscripcion/{token}.ics es de solo lectura y usa firma, no JWT. Enlace invalido/revocado devuelve 404; fallos de datos devuelven error, no un calendario vacio que pueda borrar eventos del proveedor. Nuevo paciente sin vinculo de Agenda recibe calendario vacio hasta tener citas.

Ventana: 30 dias previos y 365 siguientes, hasta 1000 citas; un exceso falla sin truncar. UTF-8, CRLF, lineas de hasta 75 octetos, UID estable y fechas UTC conforme RFC 5545. Cache-Control privado/no-store, noindex y no-referrer. Se comprobaron permisos, identidades cruzadas, revocacion, formato, filtros y errores en tres bases temporales; smoke/diary existentes y navegador ficticio a 390/1440px. No se suscribieron calendarios externos ni enviaron correos en pruebas.

Fuentes: https://datatracker.ietf.org/doc/html/rfc5545 y https://support.google.com/calendar/answer/37100
