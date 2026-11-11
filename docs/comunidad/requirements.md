# Requisitos: Comunidad y publicaciones fijadas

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
