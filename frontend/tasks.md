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

## Detalles y seguimiento de citas profesionales

- [x] Compactar los pendientes y mostrar contadores por tipo.
- [x] Añadir detalles de próxima cita con acciones según estado.
- [x] Conectar Meet y mostrar el resultado de la preparación.
- [x] Verificar compilacion, lint, pruebas de Agenda y el listado profesional en PostgreSQL.

## Agenda profesional unificada

- [x] Compartir el cálculo de horas libres con la agenda de pacientes y restringir la consulta profesional a la especialista autenticada.
- [x] Unir calendario, detalle y edición de disponibilidad. Verificar la interfaz y el contrato de Agenda.

## Citas y notas del expediente

- [x] Unificar historial, detalle y notas del expediente.
- [x] Conectar la cita profesional con el expediente y comprobar el guardado vinculado.

## Sesiones de actividades en Agenda

- [x] Consultar sesiones autorizadas y mostrarlas junto a las citas.
- [x] Mostrar disponibilidad de la especialista seleccionada para la paciente y actualizar estados de Agenda.
- [x] Comprobar visibilidad, transiciones de cita y pagos en PostgreSQL temporal.

## Secciones de la agenda profesional

- [x] Recuperar los tres accesos reutilizando el calendario y las acciones existentes.
- [x] Conservar la fecha en los atajos entre citas, disponibilidad y alta de horarios.

## Preparación para Vercel

- [x] Agregar compilación Vite, resolución de rutas directas y cabeceras para ventanas de Google.
- [ ] Definir y verificar la conexión entre la publicación y la base local.
- [ ] Configurar URLs públicas de APIs y las autorizaciones de Google.
- [ ] Publicar y probar acceso, actividades, citas y recordatorios desde el sitio público.

## Cabecera de inicio en movil

- [x] Agregar menu desplegable accesible para pantallas pequenas.
- [x] Comprobar enlaces, teclado y ausencia de desbordamiento en movil y escritorio; ejecutar lint y build.

## Acceso compacto en movil

- [x] Adaptar el acceso para mostrar el formulario primero en telefono.
- [x] Comprobar movil, escritorio, validacion, visibilidad de contrasena y navegacion; ejecutar lint/build.

## Navegacion inferior movil

- [x] Separar etiquetas y botones y permitir desplazamiento horizontal.
- [x] Verificar tamanos de telefono, secciones largas y escritorio; ejecutar lint/build.

## Inicio compacto del diario

- [x] Retirar introduccion y reorganizar las opciones en tarjetas compactas accesibles.
- [x] Comprobar movil/escritorio, registro e historial con datos simulados; ejecutar lint/build.

## Reagenda manual y etiquetas de estado

- [x] Permitir a la especialista proponer horario manual o bloque disponible al reagendar una cita confirmada.
- [x] Unificar las etiquetas de citas/pagos en tiras de ancho completo con texto centrado, grande y en negrita.
- [x] Integrar ambos cambios sobre `develop` y verificar pruebas, build y lint.


## Inscripcion e inicio del curso

- [x] Ajustar etiquetas de inscripcion y explicar donde se define el inicio del curso.
- [x] Ejecutar lint y build del frontend.
