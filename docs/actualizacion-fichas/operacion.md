# Fichas actualizadas y rechazos sin pagos

La paciente ve las fichas Activa, incluidas las de vista_previa. La bandera de vista previa permite leer antes de inscribirse; no oculta el contenido a una inscrita. Las fichas Borrador/Deshabilitada siguen fuera de su detalle. Se verifico que el curso publicado consultado ya tenia una ficha Activa; la pantalla abierta podia conservar la respuesta anterior porque solo cargaba al entrar.

Mis actividades agrega Actualizar contenido y vuelve a consultar al recuperar foco/visibilidad. No descarta el contenido durante la lectura ni actualiza automaticamente con un envio de evidencia abierto. La version de solicitud evita que una respuesta anterior sustituya al curso seleccionado. No hay sondeo continuo, ni cambios de estado o publicacion automatica de fichas.

Eliminar curso acepta solicitudes exclusivamente Rechazada solo si no tienen inscrita_por ni fecha de reserva, precio reservado, periodo de pago o cualquier campo/version de comprobante. Cualquier inscripcion/solicitud pendiente o historial de evidencia, chat o recordatorio futuro sigue impidiendo eliminar. La verificacion transaccional y los bloqueos de curso/fichas se conservan; Drive se conserva. No se ejecuto DELETE sobre cursos reales.

Sin migraciones. 32 pruebas PostgreSQL de cursos (incluidas solicitudes rechazadas limpias, cada rastro de pago, visibilidad de fichas Activa de vista previa/privadas y borradores); smoke, lint/build y navegador sintetico a 390/1440px. La prueba reproduce pantalla inicialmente vacia, publicacion posterior, actualizacion manual y por foco, error conservando el contenido, y comentario de evidencia intacto sin refresco durante el envio.
