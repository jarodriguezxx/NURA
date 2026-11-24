# Calendario personal con Google
- Paciente autenticada conecta su propia cuenta mediante consentimiento OAuth; no cambia el acceso ni Meet de NURA.
- Permiso calendar.app.created, calendario secundario NURA - Mis citas; no leer calendarios ajenos.
- Sincronizar citas confirmadas y sus cambios/cancelaciones con identificadores estables, sin duplicados ni datos clínicos.
- Estado OAuth de un uso, caduca 10 minutos, ligado al navegador y paciente, PKCE; tokens cifrados solo servidor.
- Desconectar detiene sincronización y elimina credenciales locales; explicar cómo quitar el calendario en Google.
- Actualizar al conectar y manualmente; revisión automática cada 30 minutos con límite por ejecución.
- Conservar suscripción ICS; enlace de suscripción Apple y opción de copia para otros calendarios.
- No afirmar conexión completada antes de validar consentimiento y crear calendario; errores recuperables sin reenvíos ambiguos.
