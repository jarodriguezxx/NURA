# Publicación de cambios integrados — 29 noviembre 2026

Incluye c1c64e0 y 53ae42b, revisión de flujos a3ed663 y resolución de integración f220ffb, conservando autores. Incorpora acceso «Agendar cita» desde disponibilidad del panel móvil con fecha/especialista seleccionadas.

## Base de datos
032_actividades_pago_automatico.sql aplicada a Neon auth_db después de respaldo completo privado de 33 tablas, restauración con funciones/triggers e índices, comparación de todos los datos y ensayo de la migración en base temporal. Operación aditiva y atómica: taller.confirmacion_automatica boolean NOT NULL DEFAULT false; hash de los datos anteriores comparado en la transacción. No se activó automáticamente en actividades existentes. Evidencia privada con hash del respaldo y script.

## Verificación
Lint/build, 66 Node, autenticación smoke, actividades smoke (incluye confirmación automática, revisión y reemplazo de comprobante) y 37 casos de cursos con Drive simulado aprobados. Nuevo botón móvil comprobado a 320/390 px claro/oscuro, sin reservas reales. Inicio paciente 9 grupos y profesional 11 grupos se ejecutan con APIs ficticias; su sesión simulada ahora cubre restauración/recarga después de acceso.

Sin envío de correos, creación de eventos de Meet ni cambios de inscripciones reales durante esta publicación.
