# Avisos de citas y recuperacion de acceso

- Recuperar contrasena por correo desde Iniciar sesion y una pagina para elegir y confirmar la nueva contrasena.
- Respuesta generica para correos registrados o desconocidos; limite persistente de solicitudes. Token aleatorio de un solo uso, hash en PostgreSQL, vencimiento 20 minutos, invalidado al cambiar contrasena. No usar tokens de sesion como recuperacion.
- Enlace con token en fragmento, origen configurado en servidor; no enviar contrasenas ni datos clinicos. Se conserva Google.
- Avisos por correo a la paciente de confirmacion, cancelacion, cambio de cita y recordatorio 24 h antes. No notificar retroactivamente las citas existentes al instalar.
- Preferencia real y persistente por paciente para recibir avisos, sin alterar los recordatorios existentes de cursos.
- Cola persistente y transaccional: confirmar solo cuando la cita este confirmada; Meet pendiente no equivale a cita confirmada. Ver en NURA exige iniciar sesion; no incluir enlaces de Meet ni notas en el correo.
- Reutilizar Gmail y la programacion actual cada 30 minutos. Bloqueo/concurrencia y registro previo a SMTP para evitar duplicados; resultado incierto queda en revision, sin reenvio automatico.
- Pruebas con PostgreSQL temporal y envio simulado. No enviar correos adicionales ni cambiar contrasenas reales para probar.
- Conservar datos y cambios previos. Migraciones aditivas; respaldo antes de aplicarlas en bases activas.
