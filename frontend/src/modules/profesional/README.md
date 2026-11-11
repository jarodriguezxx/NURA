# Módulo Profesional (Nutrióloga / Psicóloga)

Panel compartido por ambas especialistas. Hoy ofrece las mismas funcionalidades para cada rol;
en un futuro cada cuenta mostrará su propia información y ambas podrán compartir el panel
interdisciplinario (ver `contexto-proyecto-nura.md` §4.B y RF-12…RF-14).

- Pantalla: `pages/ProfessionalDashboard.jsx` — sidebar de 6 opciones: Inicio, Agenda y Citas,
  Pacientes y expedientes, Actividades (con pestañas Cursos, Talleres y Eventos; Talleres es
  SeccionEnPreparacion), Comunidad y Perfil.
- Actividades: `talleres/GestionTalleres.jsx` abre las pestañas y `talleres/TalleresAdmin.jsx` administra los cursos reales de PostgreSQL
  (`GET/POST /api/v1/workshops`); `TallerDetalle.jsx` resuelve las solicitudes de ingreso
  (aceptar con cupo / rechazar; la inscripción manual con `BuscarPaciente.jsx` se retiró),
  administra las fichas del curso —nueve tipos con su `vista_previa`, botón "Ver vista previa"
  y ciclo de vida (crear, editar, habilitar/deshabilitar, eliminar)— con el dropzone solo en
  Actividad/Autoevaluación, modera el mini chat de las fichas Chat ("Ver chat") y muestra el
  badge "N solicitudes" en cada tarjeta; `RecursosActividad.jsx` sube PDF/imágenes a Drive
  **solos al elegirlos** o agrega enlaces de video, y permite editar nombre/enlace y quitar
  recursos; y `RespuestasRecibidas.jsx` lista las evidencias con vista previa de imágenes en
  línea y enlace a Google Drive. El render compartido vive en `../../components/Ficha.jsx`
  (nueve fichas), `VistaPreviaCurso.jsx`, `ChatFicha.jsx`, `RecursosApoyo.jsx`
  (con vista previa de imágenes por `../../components/ImagenArchivo.jsx`), el dropzone compartido
  en `../../components/SelectorArchivo.jsx` y la vista del
  paciente en `../paciente/talleres/MisTalleres.jsx` (catálogo con solicitud para unirse,
  vista previa, vigentes + sección Historial, con edición de comentario y borrado de sus
  propias evidencias).
- Cuentas demo (contraseña pública `demo123`): `nutriologa@nura.com` (Andrea Ruiz, Nutrióloga)
  y `psicologa@nura.com` (Valeria Ortiz, Psicóloga).
- El enrutado por rol vive en `App.jsx` con `profile.rol`; el JWT se valida en el servidor.
- Todo el contenido es ilustrativo (datos ficticios con disclaimers): no se gestionan
  expedientes clínicos reales, moderación activa ni producción (restricciones de `AGENTS.md`).
