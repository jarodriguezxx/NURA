# Eliminar cursos
- Agregar Eliminar curso en las tarjetas de administracion (y etiqueta equivalente para otros tipos).
- Confirmacion accesible con nombre, aviso irreversible y conservacion de archivos Drive. Cancelar no modifica datos.
- DELETE /api/v1/workshops/{id}: solo especialistas segun los permisos actuales, 404 si no existe.
- Eliminar curso y fichas de NURA si no hay inscripciones/solicitudes pendientes, evidencia, comentario o recordatorio de una sesion futura. Los recordatorios con inicio pasado no bloquean y se retiran por la FK al eliminar el curso. Se admiten solicitudes Rechazada sin inscrita_por ni rastro de reserva/pago/comprobante. Bloquear con 409 y orientar a cerrar para conservar historial.
- Verificar en una transaccion con bloqueo del curso y sus fichas, para no perder historial ante concurrencia. Conservar archivos Drive, potencialmente compartidos entre ediciones.
- Sin reintentos automaticos. Tras fallo no quitar la tarjeta; mostrar error. Tras exito quitarla y confirmar.
- Sin migraciones ni eliminacion de cursos reales durante las pruebas.
