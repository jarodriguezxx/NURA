# Revision de calendarios del 22 de noviembre

Los commits a6beb8b y 9008d76 de AntonioON117 agregan calendarios al Inicio del paciente y la especialista, con citas, sesiones y pendientes. Permanecen intactos en el historial. No requieren migraciones nuevas.

## Dos causas diferentes

- El despliegue dpl_314RgVvNxtr2TY43YmSJcYM2CmnC fue BLOCKED, no fallo de compilacion: el autor del commit no pertenece al equipo Hobby de Vercel. La revision la publica el propietario con su identidad configurada y vinculada, mediante un commit propio de revision, sin modificar autores anteriores ni cambiar el plan o la visibilidad del repositorio.
- El aviso de la captura corresponde a una consulta fallida de la API Agenda. La pagina publica y su base respondieron 200; localmente 8001 estaba apagado, y tambien el frontend 5173. Se iniciaron ambos en segundo plano. No se activaron workers de correo/Meet ni se modificaron datos de pacientes.

El codigo no cambio las rutas de Agenda ni restauro tuneles. La pagina en Vercel sigue independiente de esta computadora. Los servicios locales iniciados manualmente deben encenderse de nuevo despues de reiniciar Windows.

## Verificacion

- Lint/build aprobados; 8 pruebas Agenda, 6 de Inicio paciente y 7 de Inicio profesional aprobadas.
- Navegador real: 8 grupos de comprobaciones para paciente y 9 para especialista. Datos y autenticacion sinteticos con NURA_MOCK_AUTH=1, sin JWT real. Cobertura de calendario, sesiones, pendientes, navegacion y moviles 320/390 px.
- Consultas reales locales con la cuenta profesional: citas, contrapropuestas, reagendas y pagos 200; health/db 200 tanto local como publico.
- Las pruebas browser aceptan NURA_MOCK_AUTH=1 para que no dependan de una cuenta demo especifica; el modo normal de login real se conserva. NODE_PATH debe resolver playwright-core, instalado fuera del repositorio en esta revision.

Referencia oficial sobre autores y equipos Hobby: https://vercel.com/docs/deployments/troubleshoot-project-collaboration

Para futuros cambios del equipo, revisar e integrar desde la cuenta del propietario antes de publicar. No falsear identidades ni reescribir commits para omitir controles de Vercel.
