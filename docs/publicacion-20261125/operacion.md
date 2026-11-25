# Publicación de develop del 25 nov 2026
Fuente revisada: 832c0f3, con sesión persistente/inactividad, navegación del panel, reagendas manuales de especialista, calendarios, contraste/tema oscuro y tipografía Fraunces. Se preservan los cambios y autores del equipo.

## Preparación
029_auth_session.sql aplicada en Neon después de snapshot HTTPS del esquema público completo de auth_db (31 tablas), restauración aislada comparando todas las filas y ensayo de la migración. Registro privado sesion-migracion.json; respaldo fuera de Git. La migración crea solo la tabla de sesiones, no cambia cuentas ni citas. No restaurar Docker sobre Neon.

La reinstalación de dependencias encontró módulos nativos ocupados por Vite. Se reparó con npm install --ignore-scripts --package-lock=false, manteniendo el servidor del usuario; quedan posibles directorios temporales de módulos cargados hasta que ese servidor cierre. No se modificó package-lock. Lint/build y 14 pruebas Node de Agenda/contraste PASS con dependencias reparadas. No se aplicaron actualizaciones forzadas.

## Comprobaciones
Smoke de autenticación PASS. Sesión HTTP/PostgreSQL aislada: cookie HttpOnly, restauración, inactividad, origen, revocación/logout y persistencia tras reinicio PASS. Agenda: 11 pruebas incluyendo integración PostgreSQL, permisos y reagendas PASS. Diario/expediente aislados PASS. Se agregó 029 a los fixtures de Comunidad y Diario: sin esa tabla sus logins de prueba fallaban, no era un cambio del producto.

Publicada el 25 nov en https://nura-phi-orcin.vercel.app. Cookie Secure/HttpOnly, origen, restauración y logout que invalida JWT en API y Agenda PASS en HTTPS real. Navegador aislado sobre la versión preparada: sesión HTTPS real con cuenta temporal, recarga, sección Diario, atrás/adelante, actividad y logout PASS; datos del dashboard simulados para no consultar ni cambiar registros clínicos. Cuenta y sesiones sintéticas retiradas. La prueba local de navegador no arrancó por memoria de Argon2; no se bajó la seguridad de contraseñas y se sustituyó por la verificación HTTPS. Registro privado publicacion-20261125-verificada.json. Sin modificar citas/pagos ni enviar correos reales.
