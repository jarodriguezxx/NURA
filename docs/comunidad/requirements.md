# Requisitos: Comunidad y publicaciones fijadas

## Autorización posterior · 24 nov 2026
Activar localmente con respaldo/migración verificados y subir los cambios a develop
para que el compañero gestione la publicación. Sustituye restricciones anteriores
de no iniciar/migrar/publicar. Ver [publicacion-develop-20261124/requirements.md](publicacion-develop-20261124/requirements.md).

## Moderación simple y etiquetas · 24 nov 2026 (vigente)
Solo **Pendientes por aprobar / Otros** y **Aprobar / Quitar**. Catálogo editable
por nutrióloga y selector de búsqueda por etiqueta en el Foro. Se conservan datos
y auditoría; no arrancar el programa ni Docker ni migrar la base local en esta tarea.
Requisitos detallados: [etiquetas-20261119/requirements.md](etiquetas-20261119/requirements.md).

## Ajuste posterior aprobado · 18 nov 2026
Foro compacto, menús opacos, tema centralizado con rutas públicas claras y aprobar/
restaurar sin comentario. Requisitos actuales de este ajuste en
[ajustes-visuales-20261118/requirements.md](ajustes-visuales-20261118/requirements.md).
No reemplaza la revisión previa ni los permisos: solo cambia su presentación y cuándo
se exige el motivo. Las secciones siguientes conservan el historial de acuerdos.

## Cambio aprobado · 18 nov 2026 (prevalece sobre los alcances históricos siguientes)
Facebook sin banner, páginas de nueve con flechas y fijadas primero; Foro con revisión
previa de publicaciones/comentarios y ediciones, etiqueta opcional, contador interno
para nutrióloga y rechazos privados al autor. Contenido existente conservado.
Requisitos y tareas actuales: [revision-20261118/requirements.md](revision-20261118/requirements.md)
y [revision-20261118/tasks.md](revision-20261118/tasks.md). Migración local aplicada el 18 nov
con autorización, respaldo restaurado/verificado y conservación de registros existentes.

## Publicación autorizada · 12 nov 2026
- Publicar Foro/moderación y fijación por nutrióloga en `origin/develop`, sin force ni
  modificar main. Incorporar antes el avance remoto `f631555` (Actividades/pagos).
- Al reanudar el 16 nov, incorporar además `9c29332` (agenda, chatbot y PDF de cursos)
  sin reescribir esos módulos; adaptar únicamente la convivencia y las pruebas propias.
- Conservar íntegro el trabajo del equipo, secretos fuera de Git y respaldar el estado
  previo. Resolver únicamente convivencia en routers, dashboards, memorias y pruebas.
- Repetir build/lint/smoke y regresión PostgreSQL/Edge en base desechable con los
  esquemas de ambas implementaciones. No migrar bases reales de Actividades por publicar.

## Moderación aprobada · 12 nov 2026 (prevalece sobre ampliaciones anteriores)
- RM-01: Comunidad conserva Facebook y Foro; retirar Testimonios y su prototipo profesional.
  Las reseñas públicas de la portada/Admin son otro módulo y no se modifican.
- RM-02: pacientes y especialistas activas pueden reportar publicaciones/comentarios visibles,
  indicando motivo (acoso, spam, datos personales, inapropiado u otro) y detalle opcional;
  Otro exige explicación. No revelar quién reporta ni ocultar automáticamente contenido.
- RM-03: un reporte pendiente por persona/contenido, deduplicado también bajo concurrencia.
  Guardar texto reportado y versión para poder revisar ediciones posteriores.
- RM-04: únicamente nutrióloga activa modera; ni paciente, psicóloga, Admin ni demo reciben
  ese permiso. Bandeja paginada de reportes pendientes, contenido/contexto y motivos/fechas.
- RM-05: mantener cierra reportes; ocultar/retirar excluyen contenido del Foro; restaurar
  permite corregir decisiones. Retirar es lógico, no borrado físico. Motivo obligatorio
  para decisiones, auditoría con actor/fecha/estado y control de versión para evitar pisadas.
- RM-06: consultar también ocultos/retirados para restaurarlos y actuar directamente sobre
  publicaciones/comentarios sin reporte. La nutrióloga no puede editar textos ajenos.
- RM-07: ocultar una publicación bloquea lectura de comentarios y toda interacción por API;
  ocultar comentario lo excluye de listados/conteos. Nadie puede editar contenido oculto
  para saltarse la decisión. Restaurar padre no restaura comentarios ocultados individualmente.
- RM-08: reportes, estados y auditoría persisten; no borrar registros físicos automáticamente
  hasta acordar retención. No añadir sanciones/cierre de cuentas, IA, emails ni cambios Meta.
- VM-01: baseline y regresión build/lint/smoke/Facebook/PostgreSQL/Edge; probar permisos,
  concurrencia, datos privados, rutas alternativas, versiones, restauración y fallos de red.
- VM-02: migración aditiva explícita tras respaldo local; conservar agenda y reseñas, dejar
  proyecto ejecutándose sin datos de prueba ni publicar en Git.

## Ampliación aprobada · 12 nov 2026 (prevalece sobre el alcance inicial)
- RF-09: llamar **Foro** al muro; conservar Facebook y Testimonios. Retirar ejemplos,
  cifras ficticias de integrantes y promesas de privacidad/seguridad no implementadas.
- RF-10: persistir publicaciones (crear/editar propias), comentarios y apoyos por cuenta
  en `auth_db`, usando identidad de servidor y el pseudónimo elegido en el perfil.
- RF-11: foro común para pacientes y especialistas activas con sesión NURA, sin publicación
  en Facebook ni acceso anónimo. No crear cohortes o permisos clínicos implícitos.
  Indicar expresamente su audiencia y evitar información clínica o identificable de terceros.
- RF-12: paginar publicaciones y comentarios; carga, vacío, errores, reintento y bloqueo
  de envíos repetidos. No confirmar guardado hasta que PostgreSQL lo confirme.
- RS-07: autoría por ID autenticado (nunca por nombre), solo autor edita; validar tamaños,
  etiquetas y campos extra; no devolver correos, IDs privados ni datos de perfil ajenos.
- RF-13: Admin y nutrióloga activa pueden fijar/desfijar Facebook (máximo tres globales);
  paciente y psicóloga no. Conservar moderación/testimonios profesionales existentes.
- RS-08: auditoría de fijadas distingue Admin de Nutrióloga, sin confundir sus IDs;
  migración aditiva, repetible y compatible con eventos históricos.
- VA-01: pruebas base antes de cambios y después: build/lint/smoke/Facebook, integración
  PostgreSQL desechable, permisos/autoría/paginación/persistencia y navegador.
- VA-02: respaldar base local antes de aplicar la migración explícita; arrancar proyecto
  al terminar. No publicar cambios Git ni modificar configuración Meta.
- Fuera de alcance: moderación real/reportes, persistencia de testimonios, adjuntos,
  notificaciones, nuevos grupos, edición/borrado de comentarios y borrado de publicaciones.

## Producto final y alcance aprobado
La paciente abre Comunidad y encuentra Facebook primero; puede cambiar a Testimonios
y Muro privado. La administradora gestiona las publicaciones fijadas desde su panel.
La página oficial será propiedad de la clienta; no se configura una cuenta Meta real
ni se solicitan credenciales durante esta implementación.

## Requisitos funcionales
- RF-01: navegación Facebook → Testimonios → Muro privado; conservar las acciones existentes.
- RF-02: seis tarjetas iniciales, incluidas las fijadas, en dos filas de tres en escritorio;
  una/dos columnas en pantallas menores. Si no hay seis publicaciones válidas, mostrar las existentes.
- RF-03: al desplazarse, agregar lotes de hasta seis debajo, sin sustituir las tarjetas previas.
  Ofrecer botón accesible para cargar/reintentar; no descargar un historial ilimitado por petición.
- RF-04: Admin puede fijar/desfijar hasta tres publicaciones de la página configurada.
  La selección es global, persiste al reiniciar y no modifica Facebook.
- RF-05: fijadas primero en orden de posición; las demás mantienen el orden del feed de Meta.
  Consultar fijadas por ID aunque ya no estén en el feed reciente; no repetirlas al paginar.
- RF-06: impedir una cuarta fijada incluso con escrituras concurrentes. Reintentar la misma
  acción no duplica registros. Desfijar sigue disponible si Meta falla.
- RF-07: si Meta confirma que una fijada ya no está accesible, no mostrar una copia antigua;
  Admin puede retirar su ID. Un fallo de red no equivale a publicación eliminada.
- RF-08: estados de carga, vacío, error y reintento; un fallo al cargar más conserva lo ya visto.

## Seguridad
- RS-01: lecturas con sesión NURA; escrituras exclusivamente con Admin validado en servidor
  y existente en PostgreSQL. No conceder permisos a pacientes ni especialistas.
- RS-02: validar ID, propiedad de la página, campos, tamaño, esquema y dominios de URLs.
  Texto sin HTML ejecutable; enlaces externos sin referente ni acceso a window.opener.
- RS-03: token y App Secret solo en backend; añadir appsecret_proof si se configura el secreto.
  Sin redirecciones, URLs arbitrarias, respuestas de error privadas ni paginación original de Meta.
- RS-04: caché breve y acotada, límites de peticiones por sesión y del proveedor por proceso;
  cursores firmados, temporales y vinculados a página/selección. Registrar cambios sin secretos.
- RS-05: limitar la petición completa al proveedor; no reintentar indefinidamente.
- RS-06: no presentar estos controles locales como auditoría integral ni como protección distribuida.

## Documentación y aceptación
- Guía no técnica de creación, propiedad, seguridad y accesos de la página; procedimiento técnico
  separado de token de larga duración y recuperación ante revocación.
- Migración aditiva y comando explícito; pruebas exclusivamente en base desechable.
- Build, lint, smoke principal, pruebas Facebook (contrato/permisos/límites), integración PostgreSQL
  (persistencia/concurrencia) y navegador (paciente/admin, orden, scroll, móvil, regresión).
- Fuera de alcance: anuncios pagados, escritura en Meta, automatizar OAuth, MFA de NURA,
  auditoría completa del producto, cambio de dependencias/Vite, agenda y publicación de la rama.

## Integración autorizada con develop · 11 nov 2026
- Incorporar `origin/develop` (`8f518b1`) en la rama publicada de Comunidad, sin reescribir
  historia ni sobrescribir develop/main. Trabajar únicamente en NURA-facebook-review.
- Conservar íntegros agenda, cursos/fichas/solicitudes/chat, reseñas, acceso unificado y
  política de diario del equipo; adaptar solo los puntos de convivencia con Comunidad.
- Admin debe tener tanto Reseñas como Comunidad; paciente conserva Actividades con sus
  tres pestañas además de Comunidad. El acceso administrativo usa el login unificado.
- Actualizar las pruebas propias al esquema 011–015 y a la nueva navegación, no volver
  a modificar los módulos del equipo para acomodar pruebas antiguas.
- Comparar contra develop, ejecutar regresión sobre PostgreSQL desechable y navegador,
  preservar la carpeta original y publicar solo la rama de integración tras verificar.
- Las migraciones reales y la configuración Meta siguen siendo operaciones pendientes.
