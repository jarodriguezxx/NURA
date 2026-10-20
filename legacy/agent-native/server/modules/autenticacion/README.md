# Autenticación — servidor

auth-guard.ts conserva el guard existente del framework. server/middleware/auth.ts lo reexporta para mantener el descubrimiento automático del middleware.

La configuración de autenticación permanece en server/plugins/auth.ts. No se modifican sesiones ni permisos.
