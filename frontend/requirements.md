# Requisitos: agenda del paciente y profesional (contrato 2B)

## Producto final

La agenda existente de NURA refleja el flujo real de solicitudes, decisiones,
cancelaciones, reagendas individuales y cambios de franja multi-cita del servicio
`backend/schedule_service`. Conserva el calendario, la lista, las tarjetas, la
paleta y la navegación actuales. No introduce datos de ejemplo como si fueran
operativos ni modifica autenticación, dashboard u otros módulos.

## Requisitos funcionales

1. Una reserva nueva aparece como `Pendiente` hasta que la profesional la acepte;
   mostrar su vencimiento cuando exista. Nunca anunciarla como confirmada al crearla.
2. La profesional puede aceptar solicitudes pendientes. Si es virtual, la UI
   refleja `Preparando Meet` y después el estado real del worker.
3. La profesional puede rechazar una solicitud con motivo y alternativa de bloque
   o manual. El paciente puede consultar y aceptar/rechazar contrapropuestas.
4. Paciente y profesional pueden cancelar citas propias cuando la API lo permita.
   En citas virtuales, distinguir la cancelación de la cita del retiro de Meet
   (`pendiente`); consultar estado sin mostrar enlaces o IDs internos.
5. Paciente o profesional pueden solicitar una reagenda individual de cita
   confirmada. Solo la otra parte decide. Conservar y presentar la cita original,
   la alternativa y sus estados; en virtual, no reemplazar la original hasta que
   el nuevo Meet quede confirmado.
6. La profesional puede proponer un cambio de horario de una franja. Si hay citas
   afectadas, mostrar bloqueo, progreso, solicitudes de reagenda asociadas y opción
   de descartar. No indicar que el cambio terminó hasta que el backend lo confirme.
7. Consultorio se configura una sola vez por profesional. Las nuevas franjas no
   configuran modalidad ni consultorio por separado; el paciente elige entre las
   modalidades que ofrezca la API.
8. Toda acción usa el JWT en memoria, instantes UTC/zona IANA devueltos por el API,
   errores explícitos y actualización posterior del estado. No reintentar
   automáticamente escrituras cuya respuesta se perdió.
9. Una tarifa ya guardada permanece bloqueada hasta activar «Cambiar precio»;
   tarifa inicial sin configurar puede editarse directamente. Los campos de tarifa
   y consultorio usan el fondo hueso `#FCFAF2` del formulario de disponibilidad.
10. La nutrióloga puede proponer, para una cita confirmada, un horario manual fuera
    de los bloques disponibles. La propuesta conserva modalidad y duración de la cita,
    respeta la zona local, no se solapa con disponibilidad existente y sigue sujeta
    a la aceptación de la paciente y a las validaciones del servidor.

## Requisitos de experiencia

- Preservar lenguaje visual y controles actuales; añadir decisiones en las
  superficies de agenda ya existentes, no rediseñar el dashboard.
- Estados de carga, vacío, error, vencimiento y conflicto visibles y accesibles;
  botones con nombres de acción claros y estados ocupados/inhabilitados.
- En las tarjetas de próximas citas de la profesional, mantener el botón
  «Proponer reagenda» alineado a una altura uniforme entre citas virtuales y
  presenciales, aunque estas últimas muestren consultorio.
- Todas las etiquetas de estado de citas y pagos usan una tira de ancho completo,
  con texto centrado, grande y en negrita; los colores pueden seguir indicando
  el tipo de estado.
- La API es autoridad para permisos, plazos y carreras. La UI puede ocultar una
  acción obviamente vencida, pero debe manejar respuestas 403/404/409 y refrescar.
- No mostrar nombres/datos de otra persona, datos clínicos ni detalles privados de
  Google. En agenda profesional, usar solo el nombre de paciente permitido por API.
- No enviar notificaciones ni cambiar autenticación, sesión, permisos o datos de
  otras áreas.

## Verificación

- Pruebas del cliente para rutas, métodos, cuerpos, zona, errores y ausencia de
  reintentos automáticos; pruebas de transformaciones de estado/fecha.
- `npm --prefix frontend run test:agenda`, `npm --prefix frontend run build` y
  `npm --prefix frontend run lint`.
- Revisar el diff para no sobrescribir cambios paralelos. No hacer commit.

## Detalles y seguimiento de citas profesionales

- Mostrar los pendientes en una línea cuando la lista esté vacía, y distinguir solicitudes, reagendas y comprobantes cuando haya trabajo.
- Mostrar la fecha en español y permitir consultar el pago, la modalidad y la reagenda desde el detalle.
- Abrir Meet solo para citas virtuales confirmadas de la especialista asignada. Distinguir preparación, demora y fallo confirmado, e indicar el siguiente paso.

## Disponibilidad reservable

- La especialista y la paciente consultan el mismo cálculo de horas reservables de la API.

## Citas y notas del expediente

- La cita y sus notas comparten el detalle en el expediente. El formulario aparece dentro de Notas de esta cita y admite notas de seguimiento vinculadas antes de confirmar el pago.
- Agenda abre el expediente de la paciente en la cita seleccionada. Las notas generales y de agendas anteriores permanecen disponibles.
- La API principal y Agenda consultan la misma base de citas. Las notas distinguen su base de origen.

## Sesiones de actividades en Agenda

- Agenda muestra las sesiones programadas de la especialista que organiza y de la paciente con una inscripción confirmada. Los enlaces se entregan solo a estas cuentas.
- La paciente puede identificar días con disponibilidad. Las agendas vuelven a consultar los estados en la pestaña activa sin cerrar los formularios de cita.

## Secciones de la agenda profesional

- Citas es la vista inicial y reúne pendientes, citas y sesiones de actividades.
- Mi disponibilidad muestra las franjas guardadas y horas libres del día, con acceso desde Citas conservando la fecha.
- Definir disponibilidad concentra la creación de franjas por fecha o semana, la tarifa y el consultorio.

## Publicación en Vercel

- El frontend Vite se despliega desde frontend y sus rutas de acceso y actividades cargan index.html al abrir enlaces directos.
- Las direcciones públicas de las APIs se configuran con VITE_API_URL y VITE_AGENDA_URL.
- Las credenciales de Gmail, PostgreSQL, Facebook y Google se guardan únicamente en el entorno del backend.
- La publicación funcional depende de verificar acceso desde internet a las APIs y de estas a PostgreSQL.

- La prueba publicada usa dos túneles HTTPS autorizados para las APIs locales. PostgreSQL y los procesos de Meet y correo siguen en el equipo.
- Las APIs aceptan solo los orígenes exactos configurados y conservan los permisos por JWT.
- Los túneles rápidos cambian de hostname cuando se reinician y requieren actualizar las URLs y volver a desplegar.

## Cabecera de inicio en movil

- Hasta 900 px, mostrar la marca y un boton de menu; desplegar enlaces y acceso sin desbordamiento horizontal.
- Conservar navegacion de escritorio, cerrar al elegir un enlace y permitir Escape con retorno de foco.

## Acceso compacto en movil

- Hasta 680 px, mostrar directamente el formulario, ocultar la introduccion decorativa y conservar logo y regreso al inicio.
- Mantener el diseno de escritorio, las opciones de acceso, validaciones y campos legibles sin desbordamientos.

## Navegacion inferior movil

- Mantener todas las secciones con botones de ancho fijo y etiquetas completas de hasta dos lineas, sin encimarlas.
- Permitir desplazamiento horizontal visible y conservar seleccion, iconos y navegacion de escritorio.

## Inicio compacto del diario

- Retirar el bloque introductorio grande y presentar Registrar un momento y Mi historial como accesos compactos completos.
- Conservar contador y estado del registro de hoy, apertura del formulario e historial y comportamiento de guardado.


## Inscripcion e inicio del curso

- Mostrar Inscripcion en lugar de Costo por persona en el formulario de actividades.
- Agregar Fecha de inicio del curso independiente de las sesiones y conservarla al guardar/editar; las sesiones no pueden ser anteriores. Ver docs/inicio-curso-independiente/.
