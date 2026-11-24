# Integración y operación
Integración de feature/chatbotv2 (3cb431e, desarrollo de susooooo) sobre develop actual. Se preservan autores e historial y se conservan calendario personal, notas, cursos y ajustes móviles de Facebook. Sin migraciones de base de datos.

## Alcance
POST /backend/api/v1/chat recibe pregunta (1-500 caracteres) y zona_horaria, obtiene la identidad y el rol de la base mediante JWT validado. No acepta como autoridad un rol enviado por el cliente. Es solo consulta: cursos/talleres/eventos/conferencias publicados y vigentes, especialistas activas, citas propias y resumen de pacientes para la misma nutrióloga autorizada del módulo Pacientes. No crea/cambia citas, pagos, inscripciones, expedientes ni eventos externos. Cada respuesta indica datos disponibles o que no pudo consultar; no inventa información clínica.

Las citas se piden a Agenda con el token de la misma cuenta; Agenda filtra su dueño. En Producción AGENDA_URL=https://nura-phi-orcin.vercel.app/agenda-api; no 127.0.0.1 ni túneles. Se rechazan bases con credenciales/query/HTTP remoto, no se siguen redirecciones con el JWT y las respuestas están acotadas. Canceladas/completadas/vencidas no se presentan como próximas. Hoy/mañana usa la zona validada del navegador, con fallback Mazatlán.

El acceso a lista de pacientes de la rama original se ajustó al permiso existente de la única nutrióloga activa; no habilita expedientes a psicólogas ni presenta todas las cuentas como una nueva asignación clínica. Se conservaron los componentes de Comunidad conectados al servidor, retirando el cableado a publicaciones de ejemplo que venía en la rama. El asistente pasa el JWT desde ambos paneles y mantiene conversación solo en memoria, sin tokens en URLs/localStorage. Psicóloga recibe sugerencias acordes a su acceso.

## Gemini opcional
La versión publicada usa reconocimiento local por palabras: CHATBOT_IA=off. No se dispone de GEMINI_API_KEY autorizada y no se inventó/reutilizó una clave de otro proveedor. La rama deja preparado Gemini 3.5 Flash-Lite como clasificador opcional; si se activa en el futuro, solo recibe la pregunta, no las filas de la base ni expedientes. La salida debe coincidir con una intención de lista cerrada y vuelve a pasar por permisos. No redacta SQL ni respuestas clínicas. Las respuestas/error del proveedor están acotadas y no se registra su cuerpo (puede reflejar texto privado). La cuota en memoria es por proceso, no un límite global de facturación. Configurar clave privada de servidor y revisar consentimiento/límites antes de activar. Modelo documentado por Google: https://deepmind.google/models/model-cards/gemini-3-5-flash-lite/ .

## Verificación
backend/chatbot_smoke_test.py: 9 pruebas en PostgreSQL desechable; permisos, JWT/rol falsificado, catálogo/borradores/pasados/cupos, especialistas, límite de rol clínico, token propio a Agenda, caídas, inputs, lista cerrada y respuestas acotadas. Gemini/Agenda simulados, sin datos de pacientes reales. Smoke de acceso, cloud_smoke_test, lint/build. frontend/tests/chatbot.browser.cjs prueba paciente/nutrióloga/psicóloga a 390/1440px con API ficticia, consulta, error/reintento explícito y nueva conversación.

Publicación y pruebas reales de APIs pendientes al redactar este registro; no afirmar Gemini activo ni consultas reales hasta validarlo.
