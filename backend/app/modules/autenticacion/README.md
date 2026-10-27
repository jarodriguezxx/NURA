# Autenticación

routes.py expone POST /registro, POST /login y GET /perfil. El modo por defecto es PostgreSQL: database.py usa las credenciales privadas de backend/.env para consultar auth_db.public.usuario; service.py guarda contraseñas Argon2id y valida JWT HS256 de una hora. El registro público crea solo pacientes y rechaza correos duplicados sin distinguir mayúsculas.

Aplicar backend/migrations/001_usuario_correo_normalizado.sql a volúmenes existentes. No crea, borra ni reinicia bases. Los volúmenes nuevos reciben el índice desde docker-init/01-auth_db.sql.

AUTH_MODE=demo habilita explícitamente las cuentas públicas de demo.py y deshabilita el registro; nunca se activa automáticamente por un error de base. No se implementan aquí recuperación de contraseña, OAuth, permisos clínicos ni almacenamiento MongoDB.
