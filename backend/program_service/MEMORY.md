# Memoria: servicio de programas

## Estado actual
- `app/main.py` está vacío; esta carpeta es una estructura inicial, no una API de programas operativa.
- El catálogo Actividades próximas y sus solicitudes viven en la API principal, app/modules/actividades; se apoyan en taller y taller_inscripcion. El servicio de programas continúa como estructura inicial.

## Decisiones tomadas
- Los recordatorios de cursos y talleres consultan sesiones vigentes con hora en Mazatlán, envían solo a inscritas y registran cada envío. La ejecución sin argumentos simula; el envío real se activa con Resend y una tarea periódica.
- El comprobante enviado a tiempo conserva el cupo durante la revisión. El archivo es privado en PostgreSQL; lo revisa quien creó la actividad o aprobó la solicitud. Pedir otro comprobante renueva el plazo de 48 horas y la versión evita decidir sobre un archivo sustituido.
- Mis actividades reúne inscripciones confirmadas de todos los tipos; la búsqueda y el filtro aplican a Vigentes e Historial. El historial usa el estado Cerrado.
- Las solicitudes de actividades de pago aprobadas reservan cupo por 48 horas al precio acordado. Las reservas vencidas liberan el cupo y la inscripción se mantiene pendiente.
- El panel profesional presenta el listado único de actividades en tarjetas, con filtros por tipo y estado.
- No se ha acordado desarrollar este servicio en la etapa actual de agenda.

## Errores a evitar
- Identificar las solicitudes a Resend con User-Agent de NURA: Cloudflare respondió 403 en texto plano al identificador predeterminado de Python.
- Mostrar datos ficticios de transferencia solo en desarrollo cuando falte una cuenta configurada. Mantener la CLABE de prueba enmascarada.
- En el detalle de la paciente, usar el total de inscripciones confirmadas y mantener privada la lista de participantes.
- No presentar funcionalidades ilustrativas como persistentes ni inventar permisos o reglas de negocio.
