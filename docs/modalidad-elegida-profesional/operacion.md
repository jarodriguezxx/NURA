# Activacion

Estado: codigo local verificado; no publicado.

1. Iniciar PostgreSQL local y confirmar el destino de Agenda.
2. Respaldar esa base y comprobar el respaldo antes de aplicar backend/migrations/033_schedule_modalidad_profesional.sql. No aplicar a auth_db.
3. Reiniciar API Agenda y frontend. Crear solicitud paciente sin selector de modalidad; profesional selecciona y acepta. Comprobar consultorio presencial, pago revisado antes de Meet y modalidad en avisos.
4. Antes de publicar, respaldar Agenda en Neon y aplicar la misma migracion; despues publicar API y frontend juntos. No cambiar citas anteriores.

Compatibilidad: clientes antiguos pueden seguir enviando modalidad como dato previo; la interfaz profesional nueva siempre pide la eleccion final.
