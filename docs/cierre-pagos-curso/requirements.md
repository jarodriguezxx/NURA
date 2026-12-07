# Hora de inicio y cierre de pagos del curso

## Producto final
La nutrióloga indica fecha y hora de inicio del curso, independientes de sus sesiones. Los pagos y la carga o sustitución de comprobantes se cierran dos horas antes del inicio, en America/Mazatlan. La revisión de un comprobante recibido a tiempo puede realizarse después del cierre.

## Requisitos
- R1: guardar hora_inicio del curso en el campo existente, mostrarla al crear/editar y consultar el curso.
- R2: el cierre efectivo es el menor entre el plazo de reserva, el periodo de pagos configurado y el inicio menos dos horas. En el instante exacto del cierre ya no se permite adjuntar.
- R3: validar nuevas solicitudes, aprobación con reserva pagada y adjuntar/reemplazar comprobante en el servidor; aplicar el tope también a reservas anteriores cuando el curso tenga fecha/hora.
- R4: no prolongar un plazo por solicitar reemplazo ni descartar comprobantes en revisión; confirmar manualmente sigue siendo obligatorio.
- R5: conservar cursos antiguos sin hora sin inventarles una; aplicar el cierre horario al indicar su hora. Otros tipos de actividad conservan su regla actual.
- R6: mostrar la zona horaria y el cierre en el formulario, sin migraciones ni cambios de datos reales.
