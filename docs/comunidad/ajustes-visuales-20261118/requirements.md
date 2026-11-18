# Ajustes de Foro, menús y tema

## Producto final acordado
- Encabezado del Foro compacto y con el único texto «Foro».
- Notificaciones y menú de cuenta opacos, legibles en claro y oscuro; no cambiar
  las transparencias del resto del dashboard.
- Abrir/cerrar menús no modifica el tema. Conservar la preferencia actual del
  navegador y aplicarla desde la entrada al panel, también al cambiar de cuenta.
  No inventar preferencias por cuenta ni guardarlas en el backend.
- Inicio público, acceso y registro siempre claros, sin perder la preferencia del panel.
- Aprobar y restaurar no piden motivo; conservar actor/fecha/acción/versión en auditoría,
  sin inventar comentarios. Rechazar/ocultar/retirar/mantener conservan motivo obligatorio.

## Requisitos y límites
- A1: UI, API y CHECK de PostgreSQL deben coincidir sobre motivos opcionales.
- A2: preservar eventos, publicaciones y registros previos; migración 023 aditiva y
  bootstrap equivalente. Activación local solo tras respaldo verificado, sin siembra.
- A3: pruebas de aprobación/restauración sin motivo, rechazos con motivo, auditoría,
  cambio de cuentas/tema, menús opacos, acceso claro, móvil y logout/login protegido.
- A4: conservar diseño de acceso/panel y cambios previos sin commit. No tocar Meta,
  Agenda, workers, credenciales, dependencias, main ni otros worktrees.

## Decisión de tema
La respuesta «perfecto, adelante» aprueba continuar. Se conserva la preferencia por
navegador ya existente (sin introducir persistencia por cuenta), pero su aplicación
deja de depender de montar el botón del menú. Informado antes de implementar.
