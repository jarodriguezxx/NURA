# Resultado · Comunidad, 18 nov 2026

## Entregado en código
- Facebook: retirado el banner visible; nueve tarjetas/página, tres columnas en
  escritorio y una/dos en móvil/tableta. Las fijadas siguen primero. Flechas para
  avanzar/retroceder; páginas visitadas en memoria sin nuevas consultas al volver.
  Actualizar o cambiar fijadas reinicia la navegación; errores conservan la página.
- Foro: publicaciones, comentarios y ediciones esperan aprobación. La comunidad
  no recibe contenido pendiente; autor y nutrióloga activa sí pueden leerlo. Solo
  ella decide, con versión/motivo; no se concede moderación a Admin o psicóloga.
- Rechazo: tarjeta genérica para terceros, sin autor/texto/etiqueta/fechas ni
  acciones; API reducida a id/NoDisponible. El autor conserva el texto y puede
  corregir su publicación para volver a revisión. No se añade edición de comentarios.
- Campana interna: contador de revisión/reportes para nutrióloga y acceso a la
  bandeja. Motivo de rechazo privado para el autor, paginado y con estado leído
  persistente. Destinatario derivado de la sesión. Sin email/push ni tiempo real.
- Etiqueta opcional, manteniendo las cinco opciones; validación en UI/API/base.
- Se conservan reportes, auditoría, apoyos y permisos anteriores. Decisión, aviso
  y cierre de reportes son atómicos; una decisión obsoleta/concurrente devuelve 409.

## Verificación final
- `npm.cmd --prefix frontend run build`: PASS (aviso previo de bundle >500 kB).
- `npm.cmd --prefix frontend run lint`: PASS.
- `npm.cmd --prefix frontend run test:agenda`: 7/7 PASS.
- Desde backend: `.venv/Scripts/python.exe smoke_test.py`: PASS.
- `.venv/Scripts/python.exe facebook_smoke_test.py`: 35/35 PASS.
- `.venv/Scripts/python.exe facebook_postgres_test.py -v`: 46/46 PASS, con cuatro
  scripts Edge: Facebook, moderación/reportes, Foro y revisión previa/avisos.
  Incluye regresión de cursos/PDF, Actividades/pagos, diario, reseñas y acceso.
- Comparación bootstrap/migración, repetición sin cambios de filas/estados/fijadas,
  notificaciones privadas/lectura/paginación y decisiones concurrentes: PASS.
- `git diff --check`: PASS. No se modificaron dependencias ni credenciales.

Pruebas exclusivamente sobre contenedores/bases `nura_auth_test_*` desechables.
Meta/Google/Drive simulados en estas pruebas: no acreditan integración externa nueva.
Se corrigieron un campo de paginación omitido en el modelo de comentarios y un
selector ambiguo de la prueba antigua; la ejecución final completa pasó sin omisiones.

## Activación local autorizada · 18 nov
- Usuario autorizó continuar y arrancar tras la solicitud de permiso para respaldo/migración.
- Respaldo privado en `%LOCALAPPDATA%\Temp\opencode\nura-foro-respaldo-20261118-141722-786769`:
  `auth_db-before-022.dump`, listado de restauración y `verification.json` con huellas.
  No compartir, versionar ni eliminar: el dump contiene datos privados de la base.
- Restaurado realmente en PostgreSQL desechable y comparadas todas las filas/tablas
  públicas y secuencias de auth_db; coincidencia completa. Contenedor temporal eliminado.
- Aplicada **solo 022** a auth_db en transacción, con bloqueo/timeout y comprobación
  antes de commit. Filas, estados, fijadas y secuencias previos idénticos; avisos vacíos.
- Frontend 5173, API 8000, Agenda 8001 y `/health/db` devuelven HTTP 200. Paciente:
  perfil/Foro/avisos 200, moderación 403. Nutrióloga: perfil/cola/contador/avisos 200.
- Facebook real HTTP 200: cuatro publicaciones disponibles, sin escribir en Meta.
  Una página con cuatro no se rellena artificialmente hasta nueve.
- Tras las consultas HTTP, comparadas otra vez todas las filas y secuencias de auth_db:
  intactas. No se crearon registros manuales, solicitudes, publicaciones ni eventos Google.

En otras instalaciones, respaldar y autorizar antes de migrar. `migrate_moderacion.py`
(alias de `migrate_foro.py`) prepara 008/016/017/022 en una transacción. No ejecutar
todas las migraciones por glob ni restaurar este respaldo encima de datos posteriores.

La 022 permite etiqueta nula y amplía estados/defaults; no actualiza los estados
existentes. `docker-init/24-foro-revision-previa.sql` es el equivalente para bases
nuevas. No usar `docker compose down -v` ni recrear el volumen para actualizar.

Cambios sin commit/push en `NURA-facebook-review`; main, `prueba-jaime` y los
documentos/memorias locales previos se conservan. APIs normales activas tras la
autorización; workers apagados y configuración de Meta/Google sin cambios.
