# Memoria: servicio de autenticación

## Estado actual
- `app/main.py` está vacío; la autenticación activa vive en `backend/app/modules/autenticacion`, dentro de la API principal.
- La API principal admite autenticación persistente en PostgreSQL y un modo demo explícito.

## Decisiones tomadas
- Mantener la autenticación activa en la API principal mientras no se acuerde una extracción; evitar describir esta carpeta como servicio operativo.

## Errores a evitar
- No guardar credenciales ni tokens en esta memoria ni tratar el modo demo como respaldo automático ante fallos de PostgreSQL.
- No asumir que el esquema existente incluye todas las migraciones; comprobarlo antes de cambios o pruebas.
- Revisión 10 nov 2026: una base nueva de `docker-init/` carece de `004_especialistas_admin.sql` (`admins`, `especialistas`, `must_change_password`); perfil funciona 15/15 y Google simulado 9/9 después de aplicarla en PostgreSQL aislado. El sembrador demo no inserta perfil de especialista: tras `007_nutriologa_perfil.sql` sí abre `/perfil`.
