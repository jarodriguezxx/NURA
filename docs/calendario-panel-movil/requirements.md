# Detalle del día en panel móvil
- Al tocar un día en Inicio o Agenda (paciente/profesional), abrir un panel inferior solo a anchos <=767 px. En escritorio conservar el detalle existente.
- Mostrar los datos reales del día: citas, sesiones, fichas, fechas y pendientes disponibles; conservar acciones, permisos, errores y estados vacíos. En Agenda paciente incluir accesos a pagos y cambios que vencen ese día.
- Cerrar con X, Volver al calendario, Escape o fondo exterior; conservar mes, selección, posición del documento y devolver el foco al día sin desplazarlo. Bloquear el fondo y desplazar únicamente el panel si hay muchos elementos.
- No duplicar detalles ni IDs; título accesible, foco contenido en diálogo, modo claro/oscuro, zonas seguras y rotación a escritorio. El panel debe cerrarse al abrir un detalle de cita para evitar diálogos apilados.
- Sin cambios backend, migraciones ni escrituras reales en pruebas. Probar móvil, escritorio, cierre/foco/scroll, acciones y errores antes de publicar.
