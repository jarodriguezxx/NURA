# Decisiones de NURA

- Migración solicitada por el usuario el 19 de octubre de 2026: React + JavaScript en frontend; Python + FastAPI, Uvicorn y JWT en backend.
- Conservar el diseño de acceso actual y el dashboard de la demo original.
- Organización por autenticacion, paciente, nutriologo y psicologo en ambos lados.
- Usuario demo público en memoria; PostgreSQL será una integración posterior.
- El producto requiere autenticación; esta demo valida JWT en /perfil y conserva la sesión solo en memoria.
- IA y módulos clínicos pertenecen al alcance futuro; no se conserva el runtime Agent-Native como dependencia de ejecución.
- Trabajar y publicar en develop.
- Módulo de Talleres en FastAPI con PostgreSQL (tablas `taller`, `taller_actividad`, `taller_inscripcion`, `taller_evidencia`, `taller_recurso`) bajo `/api/v1`; las actividades son de práctica libre, sin evaluación ni fechas límite.
- Las evidencias viajan a Google Drive con **OAuth de la cuenta que autoriza la app** (refresh token, alcance `drive.file`), con jerarquía `NURA/<taller>/<actividad>/<archivo>`; en PostgreSQL solo se guarda el `webViewLink`. La carpeta raíz `NURA` la crea `backend/autorizar_drive.py`. Los archivos quedan en el Drive personal de esa cuenta (privados para ella). `DRIVE_MODE=auto|real|mock` decide entre hablar con Google o simular enlaces (`auto` hace un sondeo de 1 byte al primer uso y elige por proceso); la cuenta de servicio se conserva solo como alternativa documentada porque Google no le da cuota (`storageQuotaExceeded`).
- Baja de inscripción con `DELETE` (idempotente) y `DELETE` añadido a `allow_methods` de CORS.
- Ciclo de vida de actividad: nace en `Borrador` (preparación anticipada, oculta para pacientes), se `Activa` cuando toca y puede quedar `Deshabilitada`; solo `Activa` se ve y permite enviar. Una actividad con evidencias no se elimina (409): se deshabilita para no perder envíos.
- Recursos de apoyo por actividad: archivo PDF/imagen subido a la carpeta de la actividad en Drive o enlace `http/https` (video embebido solo para YouTube/Vimeo, el resto como enlace normal). El borrado limpia Drive primero y aborta con 503 si falla, sin huérfanos.
- UX de talleres decidida por el usuario: la subida de recursos es **automática al elegir el archivo** (sin botón "Publicar"); las imágenes se previsualizan **en línea** mediante un proxy del backend (`GET .../archivo` que sirve los bytes validando el JWT en el encabezado, nunca en la query); y "cada quien lo suyo" para modificar contenido: la paciente edita su comentario y borra sus propias evidencias, la especialista renombra recursos, edita el enlace de los recursos tipo enlace y los borra (no toca evidencias de pacientes).
- Medido sobre la API real de Drive: borrar una carpeta borra su contenido de forma **asíncrona** (~3.5 s), así que `delete_activity` borra la carpeta de la actividad y Drive encadena el resto; el E2E sondea en lugar de verificar al instante.
- Ediciones por tema: `taller.tema` agrupa cursos sucesivos y el número de edición se calcula en el servidor (`max+1` por tema, sin distinción de mayúsculas) solo cuando el tema cambia; el paciente solo ve en su historial los talleres en los que se inscribió.
- Se retira el concepto de cohortes del producto: desaparecen cursos, estadísticas por cohorte y "Mi cohorte"; la sección de la especialista pasa a Talleres (con pestaña de Eventos, que se conserva intacta) y la del paciente a Talleres.
- `backend/taller_smoke_test.py` usa una base temporal `nura_auth_test_*` y un Drive falso en memoria: nunca llama a Google ni toca `auth_db`.
