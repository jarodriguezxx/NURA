# Memoria: backend principal

## Estado actual
- La API principal se ensambla en `app/main.py`; autenticación persistente y demo en `app/modules/autenticacion`.
- 11 nov 2026: integrado `origin/develop` (`8f518b1`) con Comunidad/Facebook (`c152692`) en `integracion/facebook-comunidad`.
- Se conserva acceso unificado, reseñas moderadas, diario automático de la única nutrióloga activa y Actividades del equipo.
- Actividades incluye solicitudes, nueve fichas, vista previa, chat, orden por arrastre y palabras clave (migraciones 011–015).
- La portada usa reseñas persistentes con estrellas; Admin conserva Reseñas además de Comunidad.
- Facebook añade seis por lote, cursores firmados y hasta tres fijadas globales de Admin; migración 008/Docker 14 aditivos.
- La agenda 2A conserva exactamente el código de develop. No se utiliza la agenda local divergente de la carpeta original.
- No se aplican migraciones a bases reales ni se configuran credenciales Meta durante esta integración.
- Tras integrar: build/lint/smoke, 35 Facebook, 15 integración (Edge, 23 talleres, diario y reseñas), 110 agenda y 3 Node PASS.
- La integración de Actividades agrega catálogo, historial, formulario por tipo y calendario mixto con cupo único.
- Las migraciones 016–020 integran solicitudes, calendario, costo, reservas y comprobantes. El pago se confirma manualmente; los archivos son privados.
- 12 nov 2026: aplicadas a `auth_db` las migraciones de talleres/actividades 005–007 y 011–020. `programs_db` legado tenía cinco tablas vacías; se dejó intacta. Respaldos verificados antes del cambio en `D:\NURA-respaldos\before_activities_migration_20261112_214912`.
- 13 nov 2026: Actividades y Agenda comparten localmente datos de transferencia sintéticos; CLABE inválida solo para demo. Ambas APIs se reiniciaron y las vistas de paciente muestran el mismo banco/titular, enmascaran la CLABE y avisan que no se transfiera. Valores viven solo en los `.env` ignorados.
- 14 nov 2026: aplicadas a `auth_db` las migraciones 017–020 de actividades (faltaban en local y causaban el 503 "base de usuarios" en Mis actividades). Respaldo previo en `C:\Users\orozc\NURA-respaldos\before_drive_historial_20261114_224429`.
- 14 nov 2026: permisos de Drive por contenido: recurso de ficha vista_previa → "cualquiera con el enlace"; recurso de ficha privada → lector por correo de inscritas (lazy al servir el curso/recurso, revocado en `unroll`); evidencia → lector al correo de la dueña. Helpers idempotentes/best-effort/no-op mock en `drive_service.py`.
- 14 nov 2026: requisito de cuenta Google vinculada (`cuenta_social`) para ver taller inscrito, recursos y enviar evidencias (paciente); salvaguarda: no aplica si Google Sign-In no está configurado. Mensaje 403 guía a "Cuentas conectadas".
- 14 nov 2026: cursos Cerrado congelados (409 en toda escritura de contenido, incluido comentario de evidencia y borrado de fichas de chat). Historial = el propio taller cerrado. Nueva edición: `POST /api/v1/workshops/{id}/edicion` duplica taller+fichas+recursos (reutiliza `drive_file_id`), nace Borrador con nombre «… (nueva edición)».
- 15 nov 2026: dossier de auditoría (`fpdf2`): PDF «Dossier del curso.pdf» en la carpeta del taller, siempre reescrito en el mismo `drive_file_id` (`taller.export_drive_file_id`, migración 021 + `docker-init/23-taller-dossier.sql`). Regeneración automática best-effort tras cada mutación de contenido/inscripciones/evidencias + botón manual `POST /api/v1/workshops/{id}/dossier` (permitido en Cerrado). NUNCA compartir el dossier (contiene datos personales). La regeneración debe llamarse FUERA del `with connection()` de la mutación: `_subir_dossier` actualiza la fila del taller y con `FOR UPDATE` adentro sería deadlock (ocurrió en `decide_request`).
- 15 nov 2026: la sección «Datos del curso» del dossier replica EXACTAMENTE los campos rellenables de `TallerForm.jsx` (orden y etiquetas), con sus mismos condicionales (ponente solo Conferencia; fechas/sesiones/hora solo fuera de mixta; «Sede o dirección» vs «Enlace para inscritas» según modalidad; costo «Por confirmar/Gratuita/$X MXN»). Campos vacíos se OMITEN (no «—») y no se imprimen datos extra (quién creó el taller, fecha de creación). El Calendario solo aparece en modalidad mixta. Si se toca el formulario, mantener ambos lados sincronizados.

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
- El token anterior de Meta expiró (190/463); renovarlo fuera de Git. Pruebas simuladas no acreditan Meta real.
- No guardar secretos ni tocar la carpeta original con merge pendiente; respaldo externo anterior a esta integración.
