# Tareas: adaptación de agenda al contrato 2B

Derivado de [requirements.md](requirements.md). Alcance limitado a los módulos y
servicio de agenda; preservar los cambios de diseño existentes.

## Implementación

- [x] Ampliar `services/agenda.js` con las operaciones del contrato 2B y probar
  rutas, parámetros, cuerpos y errores.
- [x] Actualizar etiquetas/fechas y avisos para que reserva, contrapropuesta,
  reagenda virtual y retiro de Meet reflejen el estado del backend.
- [x] Incorporar al paciente cancelación, solicitud de reagenda y decisión de
  contrapropuestas/reagendas recibidas.
- [x] Incorporar a la profesional aceptación/rechazo con alternativa, decisiones
  de reagendas, y seguimiento de retiro/cambio de franja multi-cita.
- [x] Alinear disponibilidad profesional con consultorio fijo y franjas sin
  modalidad configurada por horario.
- [x] Cubrir con pruebas los estados, conflictos, vencimientos y escrituras
  inciertas; no duplicar solicitudes al perder una respuesta.

## Verificación y cierre

- [x] Ejecutar pruebas de agenda, build y lint.
- [x] Revisar accesibilidad de controles, mensajes y flujos de decisión; mantener
  estilos y navegación existentes.
- [x] Actualizar `MEMORY.md` y revisar el diff. No commit.
