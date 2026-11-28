# Operación y comprobación

Código nuevo compatible antes de 030: puede leer avisos previos y no depende de columnas nuevas. Publicar primero y verificar READY/salud. Después aplicar 030 atómicamente en schedule_db_prueba de Neon, con límite de bloqueo y comparación de filas de cita/aviso antes/después. No insertar avisos por citas ya aceptadas al migrar.

Backup privado: agenda-aceptacion-migracion.json identifica el snapshot, hash, restauración/ensayo y estado de aplicación; no copiar datos de Neon a Git ni restaurar Docker sobre Neon. La instalación nueva usa docker-init/33-schedule-aceptacion-pago.sql sobre schedule_db, después de 027; instalaciones existentes usan backend/migrations/030_schedule_aceptacion_pago.sql en su base de Agenda.

Para comprobar en la página: paciente con avisos por correo habilitados solicita cita con costo, presencial o virtual; especialista acepta; queda Pendiente de pago. En la siguiente revisión automática se envía «Tu cita fue aceptada: completa el pago», con fecha/hora/modalidad, importe, plazo y Ver pago. La página exige iniciar sesión y abre los detalles para subir comprobante. Confirmación final es posterior e independiente. Si subió comprobante, pagó, canceló o venció antes de procesar el aviso, se omite.

La programación existente es aproximadamente cada 30 minutos, con posible demora; no es un correo instantáneo. No ejecutar procesadores manuales con envíos reales para probar sin autorización. SMTP incierto conserva estado revision y requiere comprobar el proveedor antes de reencolar; no se reintenta automáticamente.

Rollback de código: antes de volver a un worker anterior, desactivar la nueva rama del trigger restaurando la función de 024 (sin borrar filas) o pausar el procesamiento; el worker anterior desconoce aceptacion_pago y podría omitirlo. No retirar el tipo mientras existan filas de ese aviso.
