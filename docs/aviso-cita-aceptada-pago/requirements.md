# Correo de cita aceptada pendiente de pago

- Cuando la especialista acepte una solicitud de cita con costo y pase de pendiente a pendiente_pago, encolar un aviso transaccional a la paciente, para presencial y virtual.
- Asunto de aceptación pendiente de pago, fecha/hora/modalidad, importe reservado, plazo real y botón «Ver pago» al detalle autenticado de la cita. No incluir datos clínicos, cuentas bancarias, comprobantes ni enlaces de Meet en el correo. No presentarlo como confirmación final.
- Usar Gmail, preferencias y revisión programada existentes (aproximadamente cada 30 minutos); no añadir servicios ni cuotas.
- Un solo aviso por cita/tipo/inicio. Validar al procesar que siga pendiente de pago inicial, con plazo y cita futuros. Omitir si ya pagó/subió comprobante, pidió reemplazo, canceló, venció o es propuesta descartada. No generar avisos retroactivos al migrar.
- Conservar confirmación final, cambios, cancelación y recordatorios. SMTP incierto queda en revisión y no se reenvía automáticamente.
- Migración aditiva 030 en schedule_db_prueba; respaldo restaurable y ensayo antes de aplicarla en Neon. Publicar código compatible antes de habilitar el nuevo evento de base, para evitar que un worker anterior lo omita.
- Probar contenido, privacidad, cola/idempotencia, rollback, preferencias, vencimiento/cancelación/pago y ambos tipos de cita con PostgreSQL aislado y SMTP simulado; no enviar pruebas reales sin autorización específica.
