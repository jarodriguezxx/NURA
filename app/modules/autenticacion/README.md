# Autenticación — interfaz

pages/LoginPage.tsx conserva la pantalla de acceso existente, sin cambios visuales ni de comportamiento. app/routes/_index.tsx mantiene la ruta / y sus metadatos.

El formulario actual es visual: su envío sigue usando preventDefault. Esta reorganización no conecta credenciales ni crea sesiones. La autenticación del framework continúa en server/plugins/auth.ts.
