# Calendario personal por suscripcion
- Sustituir Proximamente por gestion real en el perfil del paciente. Elegido por el usuario: suscripcion gratuita, sin OAuth ni otra clave de API.
- Cada paciente activa voluntariamente un enlace privado revocable. Sesion obligatoria para consultar/activar/desactivar su suscripcion; no admitir IDs ajenos del navegador.
- iCalendar de solo lectura con citas confirmadas/completadas y cancelaciones de citas antes confirmadas, de 30 dias previos a 365 siguientes. Excluir solicitudes, pagos pendientes y alternativas de reagenda no aceptadas.
- Resolver id_usuario de auth a id_paciente de patients antes de consultar Agenda. No confundir ambos identificadores.
- Solo fecha/hora y modalidad, titulo generico Cita en NURA y enlace al detalle protegido. Excluir nombres, notas, diagnosticos, pagos, Meet y direcciones del feed.
- URL firmada con proposito separado, secreto solo servidor, version aleatoria por paciente y revocacion inmediata en NURA. No guardar JWT ni enlaces privados en navegador o Git. No-cache y no indexacion.
- UI explica actualizacion periodica dependiente del proveedor, enlace privado, uso de suscripcion y efecto de desactivar (no borra lo ya copiado). Instrucciones Google Calendar y compatibilidad iCalendar.
- Sin suscripciones ni correos reales durante pruebas. Los recordatorios existentes siguen independientes; cursos/talleres fuera de esta primera version.
- Migracion aditiva en auth_db, Docker nuevo y respaldo antes de aplicar local/Neon. Probar aislamiento, revocacion, horarios UTC, UID estable, escape de texto, errores y movil.
