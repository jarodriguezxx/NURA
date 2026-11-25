# Publicación de Comunidad en NURA
Fuente revisada: develop 933ce83. Publicación solicitada por el propietario el 24 nov 2026. Se conservan autoría y cambios del equipo; no se reescriben commits.

## Base de datos
La conexión nativa de respaldo no respondió. Se obtuvo por HTTPS una instantánea de las 29 tablas del esquema público de auth_db, con filas, columnas, restricciones, índices y secuencias. Se guardó privada fuera de Git, se verificó su hash y se restauró completa en PostgreSQL desechable comparando todas las filas. El dump nativo incompleto no es un respaldo válido y no debe usarse.

Se ensayaron por nombre exacto 022_foro_revision_previa.sql, 023_foro_motivo_opcional.sql y 024_foro_etiquetas.sql. Se aplicaron juntas en Neon con bloqueo corto/transacción atómica, comparando antes y después el hash de publicaciones, comentarios, reportes, auditoría y fijadas. Contenido existente preservado; catálogo y notificaciones verificados. Registro privado comunidad-migracion.json y respaldo en NURA-secretos/backups/comunidad-*. No restaurar Docker sobre Neon.

## Verificación y publicación
Publicado y comprobado en https://nura-phi-orcin.vercel.app el 24 nov 2026. Lint/build y cinco pruebas Node de Foro PASS; 60 casos PostgreSQL/HTTP (caso de navegador repetido por separado), 35 unitarios de Facebook y smoke de acceso PASS. Seis recorridos Edge aislados PASS: Facebook, moderación, Foro, revisión/avisos, apariencia y etiquetas. API real de ambas bandejas/etiquetas/avisos/Foro y permisos paciente/nutrióloga PASS; cuenta técnica temporal retirada, sin modificar publicaciones ni etiquetas reales. Salud de ambas APIs y protección de endpoints públicas verificadas. Registros privados comunidad-verificacion.json y comunidad-publicacion.json.

La última publicación automática del autor fue BLOCKED por los permisos del proyecto Hobby. El propietario prepara esta entrega revisada y verificada, con los autores originales conservados. No se cambian cuentas, planes ni visibilidad del repositorio.
