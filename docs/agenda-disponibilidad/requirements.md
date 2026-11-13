# Requisitos: calendario de disponibilidad profesional

## Resultado
En “Mi disponibilidad”, sustituir la lista de franjas guardadas por un calendario mensual coherente con el calendario de citas del paciente.

## Requisitos
- Dividir Agenda y Citas en tres secciones principales: Citas, Mi Disponibilidad y Definir Disponibilidad.
- Citas reúne las citas próximas, las solicitudes pendientes y un calendario con la misma vista e interacción que el calendario del paciente.
- Mi Disponibilidad conserva el calendario mensual de franjas y el detalle del día seleccionado.
- Definir Disponibilidad contiene el consultorio y el formulario para registrar horarios.
- En la definición semanal, mostrar los días como cuadros compactos seleccionables arriba y debajo solo los bloques de horario de los días incluidos.
- Las franjas nuevas usan duración fija de 60 minutos; no se muestra un control para modificarla en el formulario de definición.
- El formulario para cambiar una franja guardada debe abrirse en un diálogo modal accesible, no insertarse en el flujo del calendario.
- La configuración del consultorio muestra solo la dirección; después de guardarla queda deshabilitada hasta elegir “Cambiar dirección”. Cancelar descarta la edición y conserva la dirección guardada.
- El precio queda bloqueado tras guardarse y puede editarse mediante una acción explícita; Cancelar restaura el valor guardado. Los campos conservan nombre accesible, sin leyendas visibles sobre las cajas de texto.
- Los días con franjas deben distinguirse visualmente de los días vacíos y la selección debe ser evidente.
- Al seleccionar un día, mostrar en una tarjeta sus franjas, estado y acciones actuales para cambiar horario.
- Conservar navegación por meses, zona horaria local, carga/errores y acceso a todas las franjas del mes visible.
- Mantener el formulario de creación y la lógica de agenda sin cambios funcionales.
- Adaptar el calendario a móvil y ofrecer controles accesibles por teclado.
- Separar la configuración y el calendario en dos pestañas claramente nombradas, fáciles de cambiar y accesibles con teclado.
