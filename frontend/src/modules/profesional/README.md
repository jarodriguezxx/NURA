# Módulo Profesional (Nutrióloga / Psicóloga)

Panel compartido por ambas especialistas. Hoy ofrece las mismas funcionalidades para cada rol;
en un futuro cada cuenta mostrará su propia información y ambas podrán compartir el panel
interdisciplinario (ver `contexto-proyecto-nura.md` §4.B y RF-12…RF-14).

- Pantalla: `pages/ProfessionalDashboard.jsx` — sidebar de 6 opciones: Inicio, Agenda y Citas,
  Pacientes y expedientes, Talleres (con pestañas Talleres y Eventos), Comunidad y Perfil.
- Talleres: `talleres/TalleresAdmin.jsx` administra los talleres reales de PostgreSQL
  (`GET/POST /api/v1/workshops`); `TallerDetalle.jsx` abre inscripciones —con
  `BuscarPaciente.jsx`, un autocompletado por nombre, alias o correo que rellena la
  dirección completa— y actividades con su ciclo de vida (crear, editar,
  habilitar/deshabilitar, eliminar) más el dropzone para adjuntar un archivo de apoyo
  junto con la actividad; `RecursosActividad.jsx` sube PDF/imágenes a Drive **solos al
  elegirlos** o agrega enlaces de video, y permite editar nombre/enlace y quitar recursos;
  y `RespuestasRecibidas.jsx` lista las evidencias con vista previa de imágenes en línea
  y enlace a Google Drive. El render compartido de recursos vive en `../../components/RecursosApoyo.jsx`
  (con vista previa de imágenes por `../../components/ImagenArchivo.jsx`), el dropzone compartido en `../../components/SelectorArchivo.jsx` y la vista del
  paciente en `../paciente/talleres/MisTalleres.jsx` (vigentes + sección Historial, con
  edición de comentario y borrado de sus propias evidencias).
- Cuentas demo (contraseña pública `demo123`): `nutriologa@nura.com` (Andrea Ruiz, Nutrióloga)
  y `psicologa@nura.com` (Valeria Ortiz, Psicóloga).
- El enrutado por rol vive en `App.jsx` con `profile.rol`; el JWT se valida en el servidor.
- Todo el contenido es ilustrativo (datos ficticios con disclaimers): no se gestionan
  expedientes clínicos reales, moderación activa ni producción (restricciones de `AGENTS.md`).
