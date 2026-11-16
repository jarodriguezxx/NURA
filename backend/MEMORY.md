# Memoria: backend principal

## Estado actual
- 12 nov 2026: frontend 5173, API 8000 y agenda 8001 operativos; PostgreSQL 5433 reutiliza `nura_pgdata`. Agenda arranca heredando solo conexión/JWT de la API en su entorno, sin nuevo `.env` ni worker Meet.
- Incidencia de volumen sin tablas resuelta el 11 nov con respaldo y autorización (véase reparación abajo); no cambiar a modo demo como fallback.
- La API principal se ensambla en `app/main.py`; autenticación persistente y demo en `app/modules/autenticacion`.
- 11 nov 2026: integrado `origin/develop` (`8f518b1`) con Comunidad/Facebook (`c152692`) y publicado en develop `7c363db` con autorización explícita.
- Se conserva acceso unificado, reseñas moderadas, diario automático de la única nutrióloga activa y Actividades del equipo.
- Actividades incluye solicitudes, nueve fichas, vista previa, chat, orden por arrastre y palabras clave (migraciones 011–015).
- La portada usa reseñas persistentes con estrellas; Admin conserva Reseñas además de Comunidad.
- Facebook añade seis por lote, cursores firmados y hasta tres fijadas globales de Admin; migración 008/Docker 14 aditivos.
- La agenda 2A conserva exactamente el código de develop. No se utiliza la agenda local divergente de la carpeta original.
- Reparación local 11 nov 2026: el volumen `nura_pgdata` tenía bases sin tablas. Se respaldó con `pg_dumpall`, se aplicó esquema/migraciones a auth/patients/diary/programs sin tocar `schedule_db`, se sembraron cuentas demo/admin y se configuró `JWT_SECRET` estable; login, perfil, reseñas y Comunidad operativos. Respaldo en carpeta temporal externa.
- Meta: configuración inicial temporal sustituida por el usuario el 12 nov; token PAGE válido sin vencimiento nominal, sujeto a autorización/acceso a datos. Lectura real comprobada; nunca imprimir ni versionar credenciales.
- 12 nov: Foro común autenticado persistente (publicaciones/edición propia, comentarios, apoyos/paginación). Migración aditiva 016 y bootstrap 19, comando `migrate_foro.py`. Admin/nutrióloga activa fijan Facebook; auditoría distingue rol e ID.
- Respaldo previo a migrar local: carpeta temporal externa `nura-foro-backup-20261112`; `schedule_db` idéntica por huella. Corregidos solo roles dañados de las dos cuentas demo profesionales, sin cambiar contraseñas.
- Antes: build/lint/smoke/35 Facebook PASS; base HEAD en copia temporal: 15 integración (1 navegador omitido). Después: 25 integración con dos scripts Edge, 35 Facebook, smoke, build/lint, 109+1 agenda y 3 Node PASS. Meta real, Foro vacío y login/perfil/logout locales comprobados.
- Moderación 12 nov: migración 017/Docker 20, `migrate_moderacion.py` (alias de `migrate_foro.py`, ahora aplica 008/016/017). Reportes, snapshots, estados y auditoría persistentes; solo nutrióloga activa decide. Testimonios retirado, reseñas intactas.
- Baseline 25 integración (1 omitida); después 37 integración con tres scripts Edge, 35 Facebook, build/lint/smoke PASS. Migrada demo local tras respaldo externo `nura-moderacion-backup-20261112`; huellas agenda/contenido/fijadas coinciden. API reiniciada; Meta real y navegación local de tres roles OK.
- La integración de Actividades agrega catálogo, historial, formulario por tipo y calendario mixto con cupo único.
- Las migraciones 016–020 integran solicitudes, calendario, costo, reservas y comprobantes. El pago se confirma manualmente; los archivos son privados.

## Decisiones tomadas
- Preservar código del equipo y limitar resoluciones a conectar ambas funciones en API, paneles y documentación; sin force push ni cambios directos a develop/main.
- La selección Facebook vive en auth_db con IDs públicos y auditoría, no contenido clínico ni tokens. Cuotas/caché son por proceso.
- Solicitudes: `taller_inscripcion.estado` Pendiente/Aceptada/Rechazada; cupo al aceptar, sin inscripción manual.
- Fichas: nueve tipos en `taller_actividad`; preview solo Activa + vista_previa, sin participantes/evidencias.
- Solo Actividad/Autoevaluación admiten evidencias; vista_previa por defecto on en Bienvenida/Título.
- Chat: escribe paciente aceptado; edita autor; borra autor o especialista; curso cerrado solo lectura.
- Orden: lista completa en PUT `/workshops/{id}/activities/order`; 409 si cambió, 422 con IDs repetidos.
- Palabras clave sustituyen tema/edicion: hasta 10 de 30 caracteres; preservar conversión existente de la migración 015.
- Recursos embebidos en el editor; identidad visual de fichas en `Ficha.jsx`, chips en `chips.js`.
- `ejemplos_cursos.sql` es opcional y no va en docker-init porque depende de cuentas previamente creadas.
- Se conserva referencia del entorno anterior `.venv-anterior`; no asumir intérprete ni dependencias entre equipos.

## Errores a evitar
- Aplicar migraciones solo en pruebas no actualiza auth_db real: una columna ausente puede ocultar cursos sin borrarlos. Revisar y respaldar antes de migrar.
- No ejecutar 015 con el código antiguo que todavía necesita tema/edicion; no mezclar esquemas.
- No usar `preparar_base_test.py` contra una base real; para esta integración se utiliza exclusivamente un contenedor propio.
- Las fichas nuevas nacen en Borrador: deben estar Activa para que la paciente vea su orden.
- PowerShell puede recodificar SQL con acentos; preservar UTF-8 y verificar DB_NAME/exit code.
- Verificar `pyvenv.cfg`; instalar también requisitos de agenda/desarrollo cuando proceda.
- No usar dominios reservados como example.test en el registro de pruebas; nunca datos de pacientes reales.
- El token anterior de Meta expiró (190/463); renovarlo fuera de Git. Pruebas simuladas no acreditan Meta real.
- No guardar secretos ni tocar la carpeta original con merge pendiente; respaldo externo anterior a esta integración.
- PowerShell puede reemplazar acentos al enviar scripts por stdin: usar escapes Unicode o archivos UTF-8; no sembrar roles con caracteres dañados. Un `pg_dump` puede cambiar search_path: comparar constraints bajo el mismo contexto.
- Moderación: filtrar estados en toda ruta normal, no solo en UI; bloquear padre antes de comentario. Retirar es lógico/reversible; retención de snapshots y auditoría pendiente, sin purga automática. No confundir Testimonios retirado con reseñas públicas.
