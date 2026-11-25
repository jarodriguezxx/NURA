# Foro de Comunidad

**24 nov 2026:** interfaz simplificada a **Pendientes por aprobar / Otros**, con
**Aprobar / Quitar**, gestión de etiquetas por nutrióloga y filtro por etiqueta.
La migración `024_foro_etiquetas.sql` **se aplicó a auth_db local el 24 nov con autorización**,
respaldo y restauración aislada real verificados, sin alterar contenido ni secuencias
previas. Otras instalaciones (incluido Neon) deben revisar, respaldar y migrar
explícitamente antes de desplegar esta versión; publicar Git no migra sus bases.

**18 nov 2026:** revisión previa implementada y probada en bases desechables.
Migración `022_foro_revision_previa.sql` **aplicada a auth_db local con autorización**,
tras respaldo y restauración aislada verificada; filas/estados/fijadas/secuencias previos
intactos. Otras instalaciones deben respaldar y migrar explícitamente antes de usarla.

**Ajuste posterior del 18 nov:** aprobar y restaurar ya no piden motivo. Migración
`023_foro_motivo_opcional.sql` aplicada localmente con respaldo/restauración aislada
verificados; eventos anteriores intactos. Rechazar, ocultar, retirar y mantener sí
exigen motivo. El encabezado del Foro ahora solo dice «Foro» y es compacto.

## Uso y audiencia
- Paciente: **Mi espacio → Comunidad → Foro**.
- Especialista activa: **Comunidad → Foro**. Facebook aparece primero. Solo la
  nutrióloga activa tiene además **Comunidad → Moderación**.
- Es un foro común para pacientes y especialistas activas autenticadas. No es público,
  una conversación individual ni un grupo/cohorte con miembros limitados. El nombre
  **Foro** no elimina la autenticación. Evitar datos clínicos o de terceros.
- Publicaciones, edición de las propias, comentarios y apoyos se guardan en PostgreSQL.
  Los nombres se obtienen del perfil actual, respetando pseudónimo si está elegido;
  este no garantiza anonimato. No se envía el contenido a Facebook.
- Testimonios se retiró de Comunidad. Reportes y moderación son persistentes.
  Las reseñas de portada/Admin son independientes y se conservan. No se añaden
  adjuntos, borrado físico ni edición de comentarios.

## Base existente
Respaldar y comprobar primero el destino de `DB_NAME` y la configuración privada.
Desde `backend`:

```powershell
.\.venv\Scripts\python.exe migrate_moderacion.py
```

Aplica 008, 016, 017, 022, 023 y 024 **en una transacción**: crea tablas `foro_*`, estados/versiones,
reportes/auditoría, revisión previa, etiquetas y avisos privados, y amplía la auditoría de Facebook. El alias `migrate_foro.py` aplica
exactamente el mismo plan. No modifica usuarios ni contenido previo o bases de agenda.
Es repetible; no borra el volumen ni ejecuta todas las migraciones por glob.
Los bootstrap son `docker-init/19-comunidad-foro.sql`, `20-foro-moderacion.sql` y
`24-foro-revision-previa.sql`, `25-foro-motivo-opcional.sql` y `26-foro-etiquetas.sql`. La 022 no actualiza estados ni textos existentes:
conserva su aprobación/ocultación previa y solo cambia el default de nuevos registros.

Fijadas: Admin y nutrióloga activa pueden modificar hasta tres globales. `actor_id`
y `actor_rol` distinguen ambos tipos de cuenta; `admin_id` histórico se conserva y
queda nulo en los nuevos eventos de nutrióloga. Es un permiso de NURA, no de Meta.

## API y límites
Todas las rutas exigen JWT y cuenta persistente; no hay fallback de ejemplos en modo demo.
- `GET /api/foro/publicaciones?antes=<id>&limite=20&etiqueta=<nombre>`: `{publicaciones, siguiente}`.
  Etiqueta omitida consulta todas; el filtro es exacto y se mantiene al paginar.
  Cambiar el selector reinicia lista/cursor. Los rechazos genéricos ajenos no participan
  en filtros de etiqueta, para que no se pueda inferir su clasificación privada.
- `POST /api/foro/publicaciones`: `{texto, etiqueta?}`; devuelve publicación Pendiente (201).
  Omitir etiqueta o enviar `null` permite publicar sin ella; se valida el catálogo activo.
- `PATCH /api/foro/publicaciones/{id}`: mismo cuerpo, exclusivamente su autor; vuelve a Pendiente.
  Puede corregir también una rechazada; no reabre contenido Oculto/Retirado.
- `GET .../{id}/comentarios?despues=<id>&limite=30`: `{comentarios, siguiente}`.
- `POST .../{id}/comentarios`: `{texto}`; comentario Pendiente (201).
- `POST/DELETE .../{id}/apoyo`: activar/retirar, idempotente por cuenta.

### Etiquetas
- `GET /api/foro/etiquetas`: catálogo para cuentas del Foro. Incluye etiquetas activas
  y anteriores usadas en contenido aprobado, sin contar ni revelar contenido privado.
- En **Moderación → Etiquetas del Foro**, solo la nutrióloga activa agrega,
  renombra y elimina. Nombres 2–32 caracteres, espacios normalizados, sin duplicados
  por mayúsculas. El selector del formulario y el de búsqueda usan este catálogo.
- Eliminar desactiva para publicaciones nuevas; conserva las referencias históricas
  y permite buscar publicaciones aprobadas anteriores. Al editar una publicación se
  puede conservar su etiqueta inactiva, no asignársela a otra publicación.
- Renombrar actualiza las referencias sin publicar pendientes y aumenta la versión
  del contenido para rechazar decisiones abiertas antes del cambio. Volver a agregar
  el nombre de una etiqueta eliminada la reactiva, conservando su identidad.
- Rutas exclusivas de nutrióloga: `GET/POST /api/foro/moderacion/etiquetas`,
  `PATCH/DELETE /api/foro/moderacion/etiquetas/{id}`. POST/PATCH reciben `{nombre}`;
  DELETE requiere confirmación en la interfaz, nunca borra publicaciones.

## Reportes y moderación
- Nuevas publicaciones, comentarios y ediciones esperan aprobación, incluidas las de
  especialistas. Solo autor y nutrióloga activa leen el contenido pendiente; la comunidad
  no recibe ni texto ni metadatos. No se habilita una conversación hasta aprobar el padre.
- Nutrióloga: **Pendientes por aprobar → Aprobar/Quitar**, siempre con versión;
  motivo solo al quitar. Aprobar hace visible; quitar contenido pendiente conserva
  una tarjeta genérica a terceros. La API entrega solo
  `{id, estado: "NoDisponible"}`: sin autor, texto, fechas, etiquetas, motivo o acciones.
  En comentarios se muestra «Comentario no disponible». El autor ve su estado y recibe
  el motivo en su campana privada; la nutrióloga puede restaurar una decisión incorrecta.
- En una publicación/comentario: **Opciones → Reportar**. Motivo obligatorio;
  explicación hasta 500 caracteres, obligatoria para Otro. No ocultar automáticamente.
- Un reporte pendiente por persona/contenido, sin publicar identidad de quien reportó.
  La bandeja tampoco devuelve correos/IDs de reportantes. Texto y versión reportados
  se guardan para comparar con el texto actual si se editó después.
- Nutrióloga activa: **Moderación → Pendientes por aprobar / Otros**.
  Pendientes incluye contenido nuevo y contenido aprobado reportado, una tarjeta por
  contenido. «Ver reportes» expande motivos y snapshots, con paginación independiente.
  Otros reúne rechazados, ocultos y retirados históricos, sin cambiar sus estados guardados.
  Solo se muestran **Aprobar** y **Quitar** (para Otros basta Aprobar). Aprobar no pide
  motivo; quitar exige uno privado. Aprobar contenido reportado cierra sus reportes.
  Una decisión cierra todos los reportes pendientes de ese contenido en una transacción.
- Desde el propio Foro puede **Moderar publicación/comentario** sin reporte previo.
  No puede editar palabras ajenas; ni Admin ni psicóloga reciben permisos de moderación.
- Ocultar/retirar impide lecturas e interacciones nuevas por las rutas normales, también
  comentarios de una publicación oculta. Restaurar el padre no restaura comentarios
  ocultados individualmente. Una copia ya mostrada en un navegador no se puede revocar:
  no hay actualización en tiempo real; actualizar la vista para reflejar decisiones.
- Retirar es lógico y reversible para corregir errores, no un borrado físico.
  Se guardan actor, fecha, acción, estados y motivo cuando corresponde; aprobar/restaurar
  sin comentario guardan motivo nulo, sin fabricar texto. El control de versión rechaza decisiones
  desactualizadas con 409. No se implementa purga automática: definir retención antes
  de producción, incluyendo texto reportado y backups. El borrado de cuentas mantiene
  la cascada existente de su contenido; si se elimina una cuenta moderadora, la auditoría
  conserva el evento con actor nulo.
- No se añaden sanciones de cuenta, IA, emails, push ni moderación de Facebook.

### Avisos internos y privacidad
- La campana de pacientes/especialistas muestra motivos de rechazo/ocultación/retiro
  **solo al autor**. La selección del destinatario siempre procede de la sesión, no de
  campos del navegador. Se conserva lectura/no lectura entre sesiones.
- Para la nutrióloga, el contador cuenta contenidos por revisar sin duplicar los que
  tengan varios reportes (el total de reportes se conserva como dato separado);
  **Revisar Foro** abre Moderación. No se envían emails ni notificaciones del teléfono.
- Consulta cada 30 segundos con ventana visible, al recuperar foco y tras cambios
  propios. El Foro se actualiza con **Actualizar Foro** o al volver a entrar; no es tiempo real
  ni puede revocar copias que otro navegador ya recibió cuando el contenido era visible.
- `GET /api/foro/notificaciones/resumen`: `{no_leidas}` de la cuenta autenticada.
- `GET /api/foro/notificaciones?antes=...&limite=20`: `{notificaciones, siguiente}`.
- `POST /api/foro/notificaciones/{id}/leida`: idempotente para la destinataria;
  404 para cualquier otra cuenta. Sin acceso para Admin ni personas sin sesión.
- Estado, auditoría, cierre de reportes y aviso privado se guardan en la misma transacción;
  decisiones concurrentes/desactualizadas devuelven 409 sin duplicar avisos.

Rutas (tipo = `publicacion` o `comentario`, siempre con sesión):
- `POST /api/foro/reportes/{tipo}/{id}`: `{motivo, detalle}`; recibo sin identidad ni conteos.
- Solo nutrióloga: `GET /api/foro/moderacion/resumen`,
  `/bandeja?grupo=pendientes|otros&antes=...&limite=20`,
  `/reportes?tipo=publicacion|comentario&contenido_id=...&antes=...&limite=20` y `/{tipo}/{id}`.
  Los filtros de reportes van juntos; omitir ambos conserva la consulta histórica.
- `POST /api/foro/moderacion/{tipo}/{id}`: `{accion, motivo?, version}`.
  Acciones de la interfaz: `aprobar` y `quitar`. La API conserva aliases históricos
  por compatibilidad y no reescribe la auditoría. Quitar se registra como rechazar
  si estaba pendiente y retirar si estaba publicado; aprobar contenido quitado
  se registra como restaurar. Omitir motivo se permite al aprobar/restaurar;
  cualquier motivo proporcionado debe tener entre 3 y 500 caracteres.
- Máximo 50 resultados/página, 10 reportes/minuto por cuenta, 120 lecturas y 30
  decisiones/minuto por moderadora/proceso; no son límites distribuidos.

Máximo 50 elementos por página; texto 3–1200 y comentarios 2–600 caracteres.
Autoría y rol se comprueban en servidor, no se aceptan como campos del cliente.
La salida no incluye IDs de usuario, correos ni datos de perfil privados; `propia`
permite mostrar edición sin comparar nombres. React muestra texto sin ejecutar HTML.
120 peticiones/minuto y 30 escrituras/minuto por cuenta/proceso; no es un limitador
distribuido ni una garantía de producción. No hay actualización en tiempo real:
usar **Actualizar Foro** o volver a entrar para consultar nuevas publicaciones.
Si un envío agota el tiempo, comprobar el Foro antes de repetirlo: la creación no
dispone de idempotencia entre reintentos de red. Los apoyos sí son idempotentes.

## Pruebas
Desde `backend`: `smoke_test.py`, `facebook_smoke_test.py` y `facebook_postgres_test.py`.
La integración crea su propio contenedor/base `nura_auth_test_*`; no toca datos locales.
Si Docker está apagado, `NURA_TEST_POSTGRES_BIN` permite utilizar binarios instalados
para crear/parar/eliminar un clúster temporal propio en `NURA_TEST_TMPDIR`; nunca
conecta con el servicio PostgreSQL instalado ni lee su configuración. El navegador
es opcional y no se ejecuta sin `PLAYWRIGHT_MODULE` y `NURA_WEB_URL`.
Pruebas del cliente sin servidor: `node --test frontend/tests/foro.test.mjs`.
Incluye cursos, diario, permisos y persistencia entre conexiones/procesos/sesiones.
Para navegador seguir los puertos de [FACEBOOK.md](FACEBOOK.md); la integración ejecuta
`frontend/tests/facebook.browser.cjs`, `foro.browser.cjs`, `moderacion.browser.cjs`,
`revision.browser.cjs`, `apariencia.browser.cjs` y `etiquetas.browser.cjs` con Edge.
Los últimos comprueban tema/acceso claro/menús y administración/búsqueda por etiquetas.
La autorización posterior del 24 nov incluyó iniciar localmente y verificar los seis
recorridos en una base aislada antes de la publicación a develop; ver la entrega.
El navegador del Foro requiere PostgreSQL de prueba, no AUTH_MODE=demo.
