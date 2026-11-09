# Desarrollo de NURA

Leer README.md para instalación y ejecución. El frontend usa React con JavaScript y Vite; el backend usa Python, FastAPI y PyJWT. Node se usa como herramienta de frontend, no como backend de la aplicación.

Organizar por módulos autenticacion, paciente, nutriologo y psicologo. Compartir componentes de interfaz en frontend/src/components/ cuando existan y peticiones en frontend/src/services/. En backend, separar routes.py, schemas.py y service.py por módulo conforme crezca. Registrar los routers en backend/app/main.py. Las carpetas de profesionales son reservas documentadas, sin permisos implementados.

La migración conserva el login visual y recupera el dashboard original. Mantener el alcance de demo: usuario en memoria, JWT de una hora y datos de ejemplo claramente marcados. PostgreSQL, registro, recuperación y módulos clínicos requieren trabajo posterior. Recordar correo no significa persistir la sesión.

Validar compilación, lint, backend/smoke_test.py y navegación/login en navegador. No reintroducir las pruebas del antiguo starter Agent-Native: ejercitaban APIs eliminadas. El historial de Git conserva el starter anterior.

## Talleres (backend y Google Drive)

`backend/app/modules/talleres` sigue la misma estructura que los demás módulos: `routes.py`, `schemas.py`, `service.py`, más `drive_service.py` y `database.py`. Se registran sus rutas en `backend/app/main.py` y sus tablas en `backend/migrations/005_talleres.sql` + `006_talleres_recursos.sql` + `007_talleres_ediciones.sql` (o `docker-init/08`, `09` y `10` en volúmenes nuevos). El frontend vive en `frontend/src/modules/profesional/talleres` y `frontend/src/modules/paciente/talleres`, con las peticiones en `frontend/src/services/talleres.js`, el render compartido de recursos en `frontend/src/components/RecursosApoyo.jsx` y la vista previa de imágenes autenticada en `frontend/src/components/ImagenArchivo.jsx` (los bytes viajan por `requestBlob` de `services/api.js` con el JWT en el encabezado, nunca en la URL).

Las actividades tienen estado (`Borrador` oculta, `Activa` visible y submisible, `Deshabilitada` oculta de nuevo); el filtrado para pacientes ocurre en el servidor (`get_workshop`), nunca solo en la UI. Los recursos de apoyo son archivos PDF/imagen subidos a la carpeta de la actividad en Drive o enlaces `http/https` validados en el servidor; la especialista los renombra, edita el enlace (solo tipo enlace) y los borra. Al eliminar una actividad se borra **su carpeta** de Drive y Drive se encarga del contenido (cascada asíncrona, verificada); al eliminar un recurso o una evidencia se borra el archivo primero y la fila después; si Drive falla, la petición aborta con 503 y no se borra nada (nunca huérfanos ni en Drive ni en la base). Una actividad con evidencias responde 409 y debe deshabilitarse. Las evidencias solo las edita (comentario) y borra su dueña; las especialistas solo las leen. Los endpoints `GET .../resources/{id}/archivo` y `GET .../evidencias/{id}/archivo` sirven los bytes para vista previa validando el JWT en el encabezado. El campo `tema` del taller agrupa ediciones sucesivas y la edición se calcula en el servidor (`max(edicion)+1` ignorando mayúsculas) solo cuando el tema cambia.

El envío de evidencias valida en el servidor PNG, JPG o PDF de hasta 10 MB, sube el archivo a Drive y solo entonces escribe la fila; si la escritura falla se borra el archivo para no dejar huérfanos. Las carpetas reutilizan el id guardado en `carpeta_drive_id` (helper `_carpetas`). `DRIVE_MODE=auto|real|mock` decide entre Google real o enlaces simulados (default `auto`: un sondeo de 1 byte al primer uso). Ver `docs/GOOGLE_DRIVE.md` para el flujo OAuth (`autorizar_drive.py`) y los límites conocidos.

Verificación adicional: `backend/taller_smoke_test.py` sobre una base temporal creada con `backend/preparar_base_test.py nura_auth_test_talleres` y `DB_NAME=nura_auth_test_talleres` en el entorno. Nunca se ejecuta contra `auth_db` ni contra Google.

## Autenticacion persistente
El registro y login del backend activo ya usan PostgreSQL (ver README). El registro publico solo crea pacientes. Mantener el modo demo explicito para pruebas aisladas; nunca usarlo como fallback si falla PostgreSQL. Los permisos clinicos, MongoDB y la persistencia del resto de modulos siguen fuera de esta integracion.

## Revision inicial de accesibilidad

El enlace Saltar al contenido principal esta compartido en todas las rutas. La navegacion por rutas y por secciones enfoca el encabezado nuevo sin agregarlo al orden normal de Tab. Registro y acceso asocian mensajes con sus campos, anuncian la espera y enfocan el resultado cuando falla el servidor o termina el registro. Los grupos del diario usan fieldset/legend y las escalas tienen etiquetas asociadas. El dialogo de agenda conserva el foco, se cierra con Escape y devuelve el foco al disparador.

Comprobacion manual realizada en navegador de escritorio: Tab al enlace de salto, Enter al contenido, Espacio en Recordar mi correo, formularios vacios, fallo de credenciales, registro correcto, login/logout, menus paciente y especialista, grupos y escala del diario con flechas, Tab/Shift+Tab dentro del dialogo y Escape con retorno al boton Agendar cita. Se usaron datos sinteticos y se retiraron al terminar.

El analisis JSX con el plugin jsx-a11y ayudo a detectar las etiquetas del diario. Las advertencias sobre etiquetas anidadas del perfil y clic fuera del dialogo nativo requieren interpretacion manual: los controles tienen htmlFor/id y Escape/boton Cerrar son las alternativas de teclado. No se suprimieron reglas globalmente.

Esta revision no constituye una auditoria WCAG completa. Queda probar con lectores de pantalla reales (por ejemplo NVDA), navegadores moviles y las demas subvistas. Referencias: https://www.w3.org/WAI/tutorials/forms/notifications/ y https://www.w3.org/WAI/test-evaluate/easy-checks/skip-link/ .
