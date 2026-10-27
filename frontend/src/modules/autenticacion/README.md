# Autenticación

pages/RegisterPage.jsx conserva el diseño y envía nombre, correo y contraseña a POST /registro; muestra validaciones, carga, duplicados y confirmación de cuenta creada. No permite seleccionar roles. pages/LoginPage.jsx usa POST /login y la aplicación consulta GET /perfil. Solo recuerda el correo si se solicita; no almacena contraseñas ni tokens en el navegador. Recargar requiere volver a iniciar sesión; la cuenta continúa guardada en PostgreSQL.
