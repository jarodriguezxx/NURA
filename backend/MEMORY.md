# Memoria: backend principal

## Estado actual
- 18 nov, `social_done`: rama creada desde `origin/develop` `62da005`, aplicando solo cambios sociales y conservando Agenda del remoto. Foro con revisión previa/avisos privados, etiqueta opcional y aprobar/restaurar sin motivo; migraciones explícitas 022/023. Publicación no migra bases ni incluye configuración/datos locales. Seguimiento: `docs/comunidad/SOCIAL_DONE.md`.
- Al instalar con Docker, cada SQL abre una sesión independiente. Los scripts de perfiles y del dossier conectan explícitamente a auth_db.
- La API principal se ensambla en `app/main.py`; autenticación persistente y demo en `app/modules/autenticacion`.
- 16 nov: integrados develop `f631555` y `9c29332` con Foro/moderación; publicado/verificado `282b49c` en `origin/develop`, sin force ni main. Agenda/chatbot/cursos/pagos/PDF del equipo conservados.
- Se conserva acceso unificado, reseñas moderadas, diario automático de la única nutrióloga activa y Actividades del equipo.
- La portada usa reseñas persistentes con estrellas; Admin conserva Reseñas además de Comunidad.
- Reparación local 11 nov 2026: el volumen `nura_pgdata` tenía bases sin tablas. Se respaldó con `pg_dumpall`, se aplicó esquema/migraciones a auth/patients/diary/programs sin tocar `schedule_db`, se sembraron cuentas demo/admin y se configuró `JWT_SECRET` estable; login, perfil, reseñas y Comunidad operativos. Respaldo en carpeta temporal externa.
- Meta: configuración inicial temporal sustituida por el usuario el 12 nov; token PAGE válido sin vencimiento nominal, sujeto a autorización/acceso a datos. Lectura real comprobada; nunca imprimir ni versionar credenciales.
- 12 nov: Foro común autenticado persistente (publicaciones/edición propia, comentarios, apoyos/paginación). Migración aditiva 016 y bootstrap 19, comando `migrate_foro.py`. Admin/nutrióloga activa fijan Facebook; auditoría distingue rol e ID.
- Respaldo previo a migrar local: carpeta temporal externa `nura-foro-backup-20261112`; `schedule_db` idéntica por huella. Corregidos solo roles dañados de las dos cuentas demo profesionales, sin cambiar contraseñas.
- Moderación: ambos migradores preparan 008/016/017/022/023. Solo nutrióloga activa decide; auditoría persiste y motivo nulo solo al aprobar/restaurar. Respaldar y autorizar cada base antes de migrar; publicar Git no actualiza instalaciones.
- Migrada demo local el 12 nov tras respaldo externo `nura-moderacion-backup-20261112`; huellas agenda/contenido/fijadas coinciden. Meta real y navegación local comprobados entonces.
- 16 nov: build/lint/smoke/35 Facebook y 38 integración PostgreSQL (tres scripts Edge, 25 cursos/PDF, Actividades/pagos, diario/reseñas) PASS; agenda 156 Python + 7 Node PASS. Instalar requirements para fpdf2; Google sintético/Drive simulado en pruebas. No migrar datos locales por publicar.
- La integración de Actividades agrega catálogo, historial, formulario por tipo y calendario mixto con cupo único.
- Las migraciones 016–020 integran solicitudes, calendario, costo, reservas y comprobantes. El pago se confirma manualmente; los archivos son privados.
- Antecedentes del equipo (otras instalaciones, no esta publicación): migraciones Actividades aplicadas el 12/14 nov con respaldo externo y transferencia sintética compartida con Agenda el 13 nov; valores solo en `.env`. No asumir esos esquemas/configuraciones en cada equipo.
- 14 nov 2026: permisos de Drive por contenido: recurso de ficha vista_previa → "cualquiera con el enlace"; recurso de ficha privada → lector por correo de inscritas (lazy al servir el curso/recurso, revocado en `unroll`); evidencia → lector al correo de la dueña. Helpers idempotentes/best-effort/no-op mock en `drive_service.py`.
- 14 nov 2026: requisito de cuenta Google vinculada (`cuenta_social`) para ver taller inscrito, recursos y enviar evidencias (paciente); salvaguarda: no aplica si Google Sign-In no está configurado. Mensaje 403 guía a "Cuentas conectadas".
- 14 nov 2026: cursos Cerrado congelados (409 en toda escritura de contenido, incluido comentario de evidencia y borrado de fichas de chat). Historial = el propio taller cerrado. Nueva edición: `POST /api/v1/workshops/{id}/edicion` duplica taller+fichas+recursos (reutiliza `drive_file_id`), nace Borrador con nombre «… (nueva edición)».
- 15 nov 2026: dossier de auditoría (`fpdf2`): PDF «Dossier del curso.pdf» en la carpeta del taller, siempre reescrito en el mismo `drive_file_id` (`taller.export_drive_file_id`, migración 021 + `docker-init/23-taller-dossier.sql`). Regeneración automática best-effort tras cada mutación de contenido/inscripciones/evidencias + botón manual `POST /api/v1/workshops/{id}/dossier` (permitido en Cerrado). NUNCA compartir el dossier (contiene datos personales). La regeneración debe llamarse FUERA del `with connection()` de la mutación: `_subir_dossier` actualiza la fila del taller y con `FOR UPDATE` adentro sería deadlock (ocurrió en `decide_request`).
- 15 nov 2026: la sección «Datos del curso» del dossier replica EXACTAMENTE los campos rellenables de `TallerForm.jsx` (orden y etiquetas), con sus mismos condicionales (ponente solo Conferencia; fechas/sesiones/hora solo fuera de mixta; «Sede o dirección» vs «Enlace para inscritas» según modalidad; costo «Por confirmar/Gratuita/$X MXN»). Campos vacíos se OMITEN (no «—») y no se imprimen datos extra (quién creó el taller, fecha de creación). El Calendario solo aparece en modalidad mixta. Si se toca el formulario, mantener ambos lados sincronizados.

## Decisiones tomadas
- Preservar código del equipo; resoluciones solo de convivencia en API/paneles/documentación. Publicación autorizada por avance normal en develop, nunca force ni main.
- La selección Facebook vive en auth_db con IDs públicos y auditoría, no contenido clínico ni tokens. Cuotas/caché son por proceso.
- Solicitudes: `taller_inscripcion.estado` Pendiente/Aceptada/Rechazada; cupo al aceptar, sin inscripción manual.
- Fichas: nueve tipos en `taller_actividad`; preview solo Activa + vista_previa, sin participantes/evidencias.
- Solo Actividad/Autoevaluación admiten evidencias; vista_previa por defecto on en Bienvenida/Título.
- Chat: escribe paciente aceptado; edita autor; borra autor o especialista; curso cerrado solo lectura.
- Orden: lista completa en PUT `/workshops/{id}/activities/order`; 409 si cambió, 422 con IDs repetidos.
- Palabras clave sustituyen tema/edicion: hasta 10 de 30 caracteres; preservar conversión existente de la migración 015.
- `ejemplos_cursos.sql` es opcional y no va en docker-init porque depende de cuentas previamente creadas.

## Errores a evitar
- CORS: `allow_methods` en `app/main.py` debe incluir **PUT** (el reorden de fichas es el único endpoint PUT; sin él el navegador bloquea la petición en el preflight y parece que "no pasa nada" en la UI). `smoke_test.py` ya verifica el preflight de PUT.
- Aplicar migraciones solo en pruebas no actualiza auth_db real: una columna ausente puede ocultar cursos sin borrarlos. Revisar y respaldar antes de migrar. (14 nov 2026: ocurrió de nuevo con 017–020; el 503 engañoso ahora loguea la causa real.)
- El requisito Google de talleres solo se exige si `GOOGLE_CLIENT_ID` está configurado y no es modo demo; en pruebas las pacientes de `taller_smoke_test.py` se linkean vía `cuenta_social` y las de `actividades_smoke_test.py` usan una tabla `cuenta_social` mínima.
- No descomentar el borrado de fichas en cursos Cerrado: el congelamiento es el producto aprobado; el historial de la paciente depende de que ese contenido sea inmutable.
- Al agregar mutaciones de talleres que disparen `_regenerar_dossier`, llamarla DESPUÉS del `with connection()` (commit) — la regeneración abre otra conexión y actualiza la fila del taller; adentro causaría deadlock con `FOR UPDATE` (15 nov 2026).
- `preparar_base_test.py` y el esquema mínimo de `actividades_smoke_test.py` deben incluir la migración `021_taller_dossier.sql`: sin `export_drive_file_id` todo detalle de taller responde 503.
- `duplicate_workshop` no copia carpetas de Drive ni inscripciones/evidencias/chat: reutiliza los `drive_file_id`; la copia nace en Borrador y su nombre lleva sufijo «(nueva edición)» para evitar colisión de carpeta en Drive.
- No ejecutar 015 con el código antiguo que todavía necesita tema/edicion; no mezclar esquemas.
- No usar `preparar_base_test.py` contra una base real; para esta integración se utiliza exclusivamente un contenedor propio.
- Las fichas nuevas nacen en Borrador: deben estar Activa para que la paciente vea su orden.
- PowerShell puede recodificar SQL con acentos; preservar UTF-8 y verificar DB_NAME/exit code.
- Verificar `pyvenv.cfg`; instalar también requisitos de agenda/desarrollo cuando proceda.
- No usar dominios reservados como example.test en el registro de pruebas; nunca datos de pacientes reales.
- Renovar Meta fuera de Git; las pruebas simuladas no acreditan lectura real.
- No guardar secretos ni tocar la carpeta original con merge pendiente; respaldo externo anterior a esta integración.
- PowerShell puede reemplazar acentos al enviar scripts por stdin: usar escapes Unicode o archivos UTF-8; no sembrar roles con caracteres dañados. Un `pg_dump` puede cambiar search_path: comparar constraints bajo el mismo contexto.
- Moderación: filtrar estados en toda ruta normal, no solo en UI; bloquear padre antes de comentario. Retirar es lógico/reversible; retención de snapshots y auditoría pendiente, sin purga automática. No confundir Testimonios retirado con reseñas públicas.
