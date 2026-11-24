# Integración del chatbot
- Integrar feature/chatbotv2 en develop conservando calendarios, expedientes, Comunidad y ajustes móviles actuales.
- Asistente de solo consulta para paciente y especialista: actividades publicadas, especialistas y citas propias.
- Agenda utiliza la API pública actual con el JWT de la misma cuenta; no servidores locales ni túneles en Producción.
- Consultas de pacientes sujetas al mismo permiso de la nutrióloga activa que el módulo Pacientes; no ampliar acceso de psicólogas.
- Sin SQL generado ni modificaciones de citas/pagos; respuestas construidas con consultas fijas.
- Gemini es opcional: sin credencial funciona reconocimiento local. Nunca enviar consultas/datos de base a Gemini, solo la pregunta si se activa el clasificador.
- Errores y respuestas externas acotados, sin registrar preguntas ni secretos. Verificar permisos, datos reales y presentación móvil.
