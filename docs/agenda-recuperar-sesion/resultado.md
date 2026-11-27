# Resultado
Corrección de respuestas 401 de Agenda: renovación por cookie compartida por token con la actividad de App, propagación solo a la sesión coincidente, reintento único para peticiones rechazadas antes de ejecutar la acción. 403/404/409/red no se reenvían. Un token recién emitido rechazado no inicia un bucle de renovación; mensajes de fallo no equivalen a ausencia de citas. Cookie expirada/revocada vuelve al acceso; error de conexión conserva la sesión hasta su vencimiento normal. Los JWT permanecen en memoria.

Calendario de Inicio paciente/especialista permanece disponible con error de carga y advierte posible información desactualizada. El último refresco del paciente prevalece sobre respuestas anteriores. Errores 404/409 de una cita permanecen limitados a su petición/detalle, sin renovar la sesión.

Verificación: 23 pruebas Node de Agenda/sesión/modo oscuro PASS; lint/build y smoke de autenticación PASS. Edge con API interceptada, 390/1440 px: recuperación 401, cookie expirada, error 503 y rechazo persistente, ocho recorridos PASS. Sin excepciones JavaScript, sin bucles ni JWT en localStorage. Herramienta de navegador privada, fuera de Git. Sin escrituras a cuentas, citas, pagos, Meet o correos reales. Aviso previo de bundle >500 kB permanece.

Publicación: 714302d en develop y Vercel Producción READY. Dominio público comparado con el despliegue exacto; JavaScript con la corrección y APIs principal/Agenda HTTP 200. Sin migraciones.
