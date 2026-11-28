# Tareas

- [x] Revisar autorización, persistencia y contratos de Perfil, Citas y Actividades.
- [x] Diseñar migraciones aditivas para la cuenta actual de la nutrióloga y snapshots de pagos de ambos servicios.
- [x] Añadir API autenticada para consultar/actualizar los datos bancarios desde Perfil.
- [x] Conectar las instrucciones de pago de Citas y Actividades con la cuenta persistente y snapshot por reserva.
- [x] Añadir en Perfil la edición, validación y aviso de política de cambios.
- [x] Mostrar en pagos pendientes la cuenta del snapshot y un aviso destacado cuando los datos actuales hayan cambiado; identificar reservas antiguas sin snapshot.
- [x] Añadir pruebas aisladas de persistencia, permisos, validación, cambios de cuenta y compatibilidad de pagos.
- [x] Ejecutar lint, build, smoke de perfil/actividades/Agenda y documentar pasos de migración.
- [x] Aplicar 030 en auth_db y 025 en schedule_db el 27 nov, con respaldos verificados y revisión de tablas/columnas; filas de Actividades/Citas sin cambios.
- [x] Actualizar `backend/MEMORY.md` y `backend/schedule_service/MEMORY.md` brevemente al completar.
