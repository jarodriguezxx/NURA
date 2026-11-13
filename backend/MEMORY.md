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
