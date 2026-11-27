# Tareas

- [x] Migración 030 y equivalente de instalación nueva, sin avisos retroactivos.
- [x] Mensaje de aceptación y validación de vigencia en worker existente.
- [x] Pruebas unitarias/PostgreSQL con SMTP simulado y comprobación del enlace al pago.
- [x] Respaldo restaurable de Agenda, restauración/ensayo y registro privado.
- [ ] Publicar código compatible, aplicar migración y verificar estado público sin enviar correos de prueba reales.

Comprobaciones: 7 tests unitarios/integración PostgreSQL PASS (la integración recorre además los flujos completos de Agenda), SMTP simulado; aceptación por HTTP presencial/virtual, cola transaccional, repetición, workers concurrentes, pago/revisión/reemplazo/cancelación/vencimiento, preferencias y reaplicación sin retroactividad. Smoke del backend y lint/build PASS. Respaldo HTTPS de las 13 tablas públicas de Agenda restaurado en base desechable, con filas comparadas, restricciones, índices, extensiones, función y trigger restaurados; ensayo 030 sin alterar datos PASS. Registros privados fuera de Git. Sin correos, citas, pagos o reuniones reales de prueba.
