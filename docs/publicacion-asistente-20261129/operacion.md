# Publicación del asistente — 29 noviembre 2026

Se publica develop fa5897c, integración de chatbotv2 (PR #9), conservando autoría e historial.

Incluye asistente flotante, navegación por destinos permitidos y respuestas con tarjetas. No requiere migraciones ni nuevas credenciales. CHATBOT_IA permanece desactivado.

La revisión detectó y corrigió una respuesta antigua en tupla en la consulta de pacientes de una especialista no autorizada; ahora devuelve Resultado y no produce HTTP 500. Se adaptó la comprobación del catálogo a tarjetas y la prueba de navegador al acceso flotante. Se retiraron dos importaciones sin uso.

Validación: 9 pruebas aisladas del asistente en PostgreSQL temporal, smoke de autenticación, 4 cloud smoke, lint y build correctos. 60 pruebas Node aprobadas. Edge con APIs ficticias: paciente, nutrióloga y psicóloga en 390/1440 px; consultas, error y reintento explícito, nueva conversación, permisos y ausencia de JWT en localStorage. No se enviaron correos ni se crearon eventos reales.
