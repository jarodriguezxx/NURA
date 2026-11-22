# Cambio rechazado y cita original

La correccion distingue el estado de una propuesta de cambio del estado de la cita. Al rechazar una reagenda, la alternativa queda descartada y la cita original conserva su confirmacion y pago. No se realiza una cancelacion ni un reembolso automatico.

Paciente: la etiqueta es Cambio rechazado y el bloque Cambio de horario rechazado muestra la fecha/hora original y, si corresponde, El pago sigue confirmado en la cita original. El detalle de la cita incluye el mismo bloque. El boton dice Rechazar cambio y antes de decidir se explica que la cita original se mantiene.

Especialista: los ultimos cambios rechazados de citas futuras confirmadas aparecen separados de las solicitudes pendientes. Se puede abrir la cita original y consultar el mismo aviso. Una propuesta posterior pendiente/aceptada sustituye el aviso anterior; una cita cancelada o completada no se presenta como confirmada.

El listado autorizado de reagendas incluye estado, inicio/fin y estado del pago de la cita original, tomado de la misma consulta. Esto permite explicar el rechazo incluso si la cita original no esta entre las 100 citas cargadas en la pantalla. Los filtros de paciente/especialista y las decisiones de reagenda se conservan.

No hay nuevas migraciones. Publicacion autorizada desde develop; comprobar el despliegue en Vercel despues del push. Se recargo solo la API local de Agenda iniciada en la revision anterior; correo y Meet locales siguen deshabilitados.

Verificacion: 166 pruebas Python aprobadas con PostgreSQL desechable. Caso agregado: especialista propone un cambio de una cita pagada, paciente rechaza, ambas identidades ven la original confirmada con su pago; comprobante, version e importe permanecen intactos, y la alternativa esta cancelada sin pago transferido. Frontend: 10 pruebas Node, lint/build y navegador movil para ambos perfiles aprobados, con autenticacion/datos sinteticos. No se modificaron citas, pagos ni datos de personas reales.

El procesador de avisos omite cancelaciones de alternativas de reagenda que no se aceptaron, incluida una propuesta rechazada. Esto evita enviar Tu cita fue cancelada cuando la original sigue vigente. Las cancelaciones de citas reales siguen notificandose. La prueba PostgreSQL verifica que el aviso de la alternativa queda omitido y no se envia correo; no requiere migraciones.
