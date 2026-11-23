# Eliminacion de cursos sin historial

En Actividades, la tarjeta ofrece Eliminar curso (o el tipo correspondiente). El dialogo nombra la actividad, explica el alcance y requiere Confirmar eliminacion. Cancelar o Escape no escriben. Durante el envio los controles se bloquean. Exito retira la tarjeta y actualiza el listado; un error conserva el curso y se muestra en el dialogo.

DELETE /api/v1/workshops/{id} usa los mismos permisos de especialista que editar cursos. No crea un permiso nuevo por propietario. Un bloqueo FOR UPDATE del curso y de sus fichas precede a las comprobaciones de solicitudes/inscripciones (excepto rechazadas sin inscrita_por ni reserva, pago o comprobante), evidencias, comentarios y recordatorios futuros si la tabla existe. Si hay historial responde 409 sin eliminarlo. Un identificador inexistente responde 404. Las FKs CASCADE existentes retiran fichas/recursos solamente despues de comprobar el historial.

Los archivos y carpetas de Drive se conservan intencionalmente: otras ediciones pueden reutilizar sus IDs. No borrar carpetas ni archivos recursivamente como parte de esta accion. No se llamo a Drive real ni se elimino ningun curso real durante las pruebas.

Sin migraciones. Los estados Borrador/Publicado/Cerrado no sustituyen el control de historial: solo se elimina si no hay registros que proteger. Para cursos con historial, conservarlos cerrados.

Verificacion: taller_smoke_test.py sobre una base nura_auth_test_* temporal con Drive falso (contenido, permisos, pagos/evidencias, recordatorios y carreras de solicitud/comentario frente a eliminacion); smoke_test.py; lint/build; eliminarCurso.browser.cjs con APIs ficticias a 390 y 1440px. La prueba publicada de navegador tambien intercepta DELETE: no ejecutar eliminaciones reales para verificar la publicacion.

23 nov: los recordatorios con inicio pasado ya no bloquean si no existe otro historial protegido. La FK CASCADE los retira al eliminar el curso; los futuros siguen bloqueando. 33 pruebas aisladas de cursos, smoke y lint/build PASS. No se eliminaron cursos reales para verificarlo.
