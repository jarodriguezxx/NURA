# Módulo Profesional (Nutrióloga / Psicóloga)

Panel compartido por ambas especialistas. Hoy ofrece las mismas funcionalidades para cada rol;
en un futuro cada cuenta mostrará su propia información y ambas podrán compartir el panel
interdisciplinario (ver `contexto-proyecto-nura.md` §4.B y RF-12…RF-14).

- Pantalla: `pages/ProfessionalDashboard.jsx` — sidebar de 7 opciones: Inicio, Agenda y Citas,
  Pacientes y expedientes, Cursos, Comunidad, Estadísticas y Perfil.
- Cuentas demo (contraseña pública `demo123`): `nutriologa@nura.com` (Andrea Ruiz, Nutrióloga)
  y `psicologa@nura.com` (Valeria Ortiz, Psicóloga).
- El enrutado por rol vive en `App.jsx` con `profile.rol`; el JWT se valida en el servidor.
- Todo el contenido es ilustrativo (datos ficticios con disclaimers): no se gestionan
  expedientes clínicos reales, moderación activa ni producción (restricciones de `AGENTS.md`).
