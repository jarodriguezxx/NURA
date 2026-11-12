# Memoria: backend principal

## Estado actual
- Actividades ofrece un listado único con tipo de programa y formulario por tipo. En modalidad mixta, cada fecha tiene una modalidad y todas comparten la inscripción y el cupo total. La migración 017 agrega el calendario. La 018 agrega precio en centavos de MXN (0 gratis, NULL pendiente) y acceso. Los enlaces de las sesiones se omiten del catálogo y de la vista previa.
- Actividades próximas y el panel profesional usan taller_inscripcion. La migración 016 recupera las postulaciones anteriores sin sobrescribir decisiones. Aceptar una solicitud inscribe con el flujo actual de cursos.
- El 10 nov 2026 se resolvió el conflicto documental al integrar la agenda remota con reseñas, acceso unificado y diario automático. El README conserva la agenda conectada y el diario compartido con la nutrióloga activa.
- La API principal se ensambla en `app/main.py`; la autenticación persistente y el modo demo viven en `app/modules/autenticacion`.
- El entorno local `.venv` se recreó con Python 3.13.4 y las dependencias de `requirements.txt`; `smoke_test.py` pasó en modo demo.
- El 9 nov 2026 se verificó la API principal contra un PostgreSQL desechable en el puerto 5434 (registro, login, perfil y rechazos 401/403) sin tocar el volumen local.
- El 9 nov 2026 se integró el develop remoto (diario, talleres y expedientes) con la agenda 2A y se publicó en `origin/develop` (`9ec267a`); `smoke_test.py` y las 110 pruebas de agenda siguen pasando.
- 10 nov 2026: se completaron las 3 fases de "Actividades" en talleres: ① solicitudes de ingreso, ② fichas tipadas + vista previa, ③ mini chat. Migraciones 011, 012 y 013 (docker-init 14/15/16) aplicadas; `taller_smoke_test.py` = 22 pruebas OK, `smoke_test.py`, lint y build en 0. Sin commitear aún (HEAD `63833ea`).
- 10 nov 2026 (tarde): dashboard del paciente con entrada única **Actividades** (3 pestañas, como el especialista); identidad visual propia por tipo de ficha en `frontend/src/components/Ficha.jsx` (`ESTILOS` + `TextoLargo` para "Leer más"); iframes de YouTube/Vimeo acotados a 520 px en `RecursosApoyo.jsx`; 3 cursos de ejemplo sembrados en `auth_db` con `backend/ejemplos_cursos.sql`. lint y build en 0.
- 10 nov 2026 (noche): 4 mejoras al panel del especialista: ① reorden de fichas (arrastrar por el asa; sin flechas), ② recursos de apoyo embebidos en el editor de ficha, ③ "Tema" → **palabras clave** (chips), ④ fechas inicio/cierre en la misma fila con duración calculada. Migraciones 014/015 (docker-init 17/18) aplicadas a `auth_db` y a la base de prueba; `ejemplos_cursos.sql` con palabras clave (3 `UPDATE` ejecutados); `taller_smoke_test.py` = 23 pruebas OK, `smoke_test.py`, lint y build en 0. Siguen sin commitear.

## Decisiones tomadas
- Se conservó el entorno virtual anterior como `.venv-anterior` para revisar dependencias adicionales antes de retirarlo.
- Solicitudes: estado en `taller_inscripcion.estado` (`Pendiente/Aceptada/Rechazada`, reutiliza `inscrita_en` como fecha) sin tabla nueva; cupo solo al aceptar; `POST .../participants` eliminado (la ruta `GET /patients` se queda porque las pruebas la usan).
- Fichas: se reutiliza `taller_actividad` con 9 tipos (CHECK renombrado `taller_actividad_tipo_check`) y columna `vista_previa`; preview (`GET /workshops/{id}/preview`) devuelve solo `Activa AND vista_previa`, sin participantes/solicitudes/evidencias, e idéntico para el especialista.
- `permite_archivo` se fuerza a false salvo que el tipo final sea Actividad/Autoevaluación; `vista_previa` por defecto on solo en Bienvenida/Título (servicio), off en la DB.
- Chat: `taller_comentario` plana por ficha Chat; escribe solo paciente aceptado, edita autor, borra autor o especialista, curso Cerrado en solo lectura; en frontend `ChatFicha.jsx` (paciente) y panel "Ver chat" en `TallerDetalle.jsx` (moderación, sin composer).
- La UI dice "curso" y "ficha"; tablas/endpoint siguen `taller` / `/workshops`. "Publicado" nunca se muestra al paciente.
- Cursos de ejemplo: `backend/ejemplos_cursos.sql` (idempotente por nombre; creador por correo con fallback a cualquier no-paciente). No va en `docker-init` porque los usuarios demo los crea `seed_demo.py`, no el volumen.
- Identidad de ficha: un solo mapa `ESTILOS` en `Ficha.jsx` (banda/cabecera, paleta y escala por tipo) + componentes bespoke para Título (divisor) y Nota (post-it). `TextoLargo` mide con `useLayoutEffect` y solo ofrece "Leer más" si el texto desborda.
- Orden de fichas: columna `taller_actividad.orden` (sin unicidad) + `PUT /workshops/{id}/activities/order` con la lista completa de ids; 409 si no coincide con las actuales, 422 si repite. Frontend: solo DnD HTML5 (asa a la izquierda); las flechas ↑↓ se retiraron por decisión del usuario (un control por función). Chips de datos del curso con un color por tipo en `frontend/src/components/chips.js` (duración, palabras clave, modalidad, conteos), compartidos entre las 5 vistas.
- Palabras clave reemplazan a `tema`/`edicion` (la numeración automática de ediciones quedó fuera): `palabras_clave text[]` con máx. 10 × 30 chars, dedupe sin mayúsculas y recorte en `_palabras_clave()`; el tema existente pasó a la primera clave en la 015. Chips visibles en catálogo, detalle y vista previa.
- Editor de ficha: `SelectorArchivo` solo al crear; en edición se embebe `RecursosActividad` con prop `embebido` y "Editar" cierra el panel suelto de recursos (evita ids duplicados).

## Errores a evitar
- **Aplicar las migraciones nuevas a `auth_db` además de a la base de prueba**: el 10 nov 2026 el usuario vio "borrados" sus cursos porque 011/012/013 solo se habían aplicado a `nura_auth_test_talleres`; los datos estaban intactos pero cada petición de talleres fallaba con `UndefinedColumn`. Tras aplicarlas con `cmd /c type ... | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1` volvió a funcionar. Procedimiento también en README (migraciones en orden).
- Un entorno virtual puede dejar de funcionar si desaparece el intérprete con el que se creó; comprobar `pyvenv.cfg` antes de reconstruirlo.
- Las dependencias de cada microservicio y las de desarrollo pueden requerir instalación adicional; no asumir que `requirements.txt` las incluye.
- El registro rechaza dominios reservados como `example.test`; usar un dominio sintético normal para pruebas locales.
- Al editar migraciones con acentos desde scripts temporales, verificar `DB_NAME`: leer solo `.env` apunta a `auth_db` por error; `preparar_base_test.py` es la vía segura.
- PowerShell puede reportar exit 1 al fusionar stderr (2>&1) aunque todo haya salido bien: mirar `$LASTEXITCODE`.
- Al probar el orden desde la vista de la paciente, recordar que las fichas nuevas nacen en `Borrador`: hasta habilitarlas (`Activa`) su detalle devuelve `[]` y el orden "no se ve".
