# Requisitos: solicitudes y cambios compactos en Agenda paciente

## Resultado

La sección «Solicitudes y cambios» de la Agenda del paciente debe mostrarse como un panel desplegable, cerrado inicialmente para no ocupar el espacio de la página. El control debe parecer claramente interactivo e indicar si permite abrir u ocultar la lista. Al abrirlo, conserva las acciones, errores y controles actuales.

## Antigüedad

- Ocultar de esta sección las propuestas cuyo horario de cita tenga más de 3 días de antigüedad.
- Calcular el límite como 72 horas antes del momento actual, comparando el inicio propuesto en UTC.
- Conservar los registros en la base de datos y en el historial compartido; no borrarlos físicamente.
- Conservar sin cambios las reglas de vencimiento y decisión del backend.
- Si no hay elementos recientes pero sí registros ocultos, explicarlo sin afirmar que fueron borrados.
