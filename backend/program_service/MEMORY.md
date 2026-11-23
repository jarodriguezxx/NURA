# Memoria: servicio de programas

## Estado actual
- Recordatorios locales en backend/recordatorios_actividades.py: Gmail/Resend, próximos cursos y talleres, migración 022. Resultados inciertos quedan en revision y requieren comprobación antes de reenviar.
- El calendario de Agenda consulta sesiones por rango y cuenta. Solo la persona organizadora y participantes con inscripción confirmada reciben los enlaces de esas sesiones.
- `app/main.py` está vacío; esta carpeta es una estructura inicial, no una API de programas operativa.
- El catálogo Actividades próximas y sus solicitudes viven en la API principal, app/modules/actividades; se apoyan en taller y taller_inscripcion. El servicio de programas continúa como estructura inicial.

## Decisiones tomadas
- El comprobante enviado a tiempo conserva el cupo durante la revisión. El archivo es privado en PostgreSQL; lo revisa quien creó la actividad o aprobó la solicitud. Pedir otro comprobante renueva el plazo de 48 horas y la versión evita decidir sobre un archivo sustituido.
- Mis actividades reúne inscripciones confirmadas de todos los tipos; la búsqueda y el filtro aplican a Vigentes e Historial. El historial usa el estado Cerrado.
- Las solicitudes de actividades de pago aprobadas reservan cupo por 48 horas al precio acordado. Las reservas vencidas liberan el cupo y la inscripción se mantiene pendiente.
- El panel profesional presenta el listado único de actividades en tarjetas, con filtros por tipo y estado.
- No se ha acordado desarrollar este servicio en la etapa actual de agenda.

## Errores a evitar
- Mostrar datos ficticios de transferencia solo en desarrollo cuando falte una cuenta configurada. Mantener la CLABE de prueba enmascarada.
- En el detalle de la paciente, usar el total de inscripciones confirmadas y mantener privada la lista de participantes.
- No presentar funcionalidades ilustrativas como persistentes ni inventar permisos o reglas de negocio.
