# Publicación de Comunidad en NURA
Fuente revisada: develop 933ce83. Publicación solicitada por el propietario el 24 nov 2026. Se conservan autoría y cambios del equipo; no se reescriben commits.

## Base de datos
La conexión nativa de respaldo no respondió. Se obtuvo por HTTPS una instantánea de las 29 tablas del esquema público de auth_db, con filas, columnas, restricciones, índices y secuencias. Se guardó privada fuera de Git, se verificó su hash y se restauró completa en PostgreSQL desechable comparando todas las filas. El dump nativo incompleto no es un respaldo válido y no debe usarse.

Se ensayaron por nombre exacto 022_foro_revision_previa.sql, 023_foro_motivo_opcional.sql y 024_foro_etiquetas.sql. Se aplicaron juntas en Neon con bloqueo corto/transacción atómica, comparando antes y después el hash de publicaciones, comentarios, reportes, auditoría y fijadas. Contenido existente preservado; catálogo y notificaciones verificados. Registro privado comunidad-migracion.json y respaldo en NURA-secretos/backups/comunidad-*. No restaurar Docker sobre Neon.

## Verificación y publicación
Lint/build y cinco pruebas Node de Foro PASS. Pruebas PostgreSQL/HTTP y seis recorridos Edge aislados en curso al preparar la versión. La versión preparada debe validarse con las APIs antes de activar el dominio público. No crear reportes, publicaciones o cambios de etiqueta reales como prueba de producción.

La última publicación automática del autor fue BLOCKED por los permisos del proyecto Hobby. El propietario prepara esta entrega revisada y verificada, con los autores originales conservados. No se cambian cuentas, planes ni visibilidad del repositorio.
