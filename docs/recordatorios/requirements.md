# Recordatorios de sesiones por Gmail

- El correo de NURA envía mediante SMTP autenticado con TLS y contraseña de aplicación privada.
- Se conserva Resend como proveedor alternativo configurado explícitamente.
- Las próximas 24 horas de cursos y talleres publicados generan recordatorios solo para inscripciones Aceptada.
- Cada mensaje incluye fecha, hora de Mazatlán, modalidad y enlace a NURA. El acceso a la actividad requiere sesión.
- Una sesión con varias fechas requiere un calendario explícito. No se inventan reuniones intermedias.
- La simulación es el modo predeterminado. --prueba CORREO envía un solo mensaje sin consultar datos de pacientes.
- La inscripción se vuelve a validar antes de enviar y se registra la entrega por sesión y paciente.
- Ante un resultado incierto se conserva el estado revision para evitar reenvíos automáticos.

## Uso local

- Aplicar backend/migrations/022_recordatorios_gmail.sql en auth_db tras respaldar la base.
- En backend/.env, definir GMAIL_USER, GMAIL_APP_PASSWORD, NURA_RECORDATORIOS_PROVEEDOR=gmail y NURA_RECORDATORIOS_URL.
- Ejecutar desde backend: .\.venv\Scripts\python.exe recordatorios_actividades.py para simular.
- Agregar --enviar para procesar los recordatorios reales. --prueba CORREO envía un único mensaje de prueba autorizado.
- Los resultados en revision requieren revisar Enviados y la entrega antes de cualquier reenvío manual.
- El enlace localhost solo sirve en el equipo local. Al publicar debe apuntar al origen público HTTPS.
- La aceptación SMTP confirma que Gmail recibió el mensaje, no su colocación en la bandeja de entrada. La primera prueba real se recibió en spam.
