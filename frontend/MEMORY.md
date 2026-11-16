# Memoria: frontend

## Estado actual
- 16 nov 2026: integrado Foro/moderación persistente con develop `9c29332`, conservando agenda/chatbot/Actividades/PDF. Build/lint, 7 Node de agenda y tres scripts Edge de Comunidad PASS; Testimonios retirado, reseñas de portada/Admin conservadas.
- La agenda paciente/profesional integra el contrato 2B: solicitudes y contrapropuestas, decisiones, cancelación, reagendas individuales, consultorio fijo, franjas y cambios multi-cita.
- Verificación E2E 2B en entorno aislado (12 nov 2026): 38 comprobaciones de navegador y worker de consenso; cambio multi-cita quedó `aplicado`. Sin datos reales ni eventos Meet.
- Las franjas nuevas no cargan modalidades ni ubicación; el paciente elige modalidad y el consultorio profesional es único.
- La repetición de disponibilidad se materializa en fechas dentro de un período finito; no implica una regla semanal indefinida.
- En “Mi disponibilidad”, las franjas guardadas se exploran en calendario mensual; el día seleccionado muestra sus franjas y acciones de cambio.
- El calendario y la configuración están separados por controles tipo pestaña: “Ver calendario” y “Definir disponibilidad”; el calendario abre por defecto.
- Agenda y Citas profesional se organiza en Citas, Mi Disponibilidad y Definir Disponibilidad; Citas incluye calendario de paciente, citas próximas y flujos pendientes.
- La disponibilidad semanal se configura con cuadros seleccionables para los días y bloques compactos solo para los días activos; el estado y contrato de guardado no cambian.
- En la pestaña Citas, la lista de próximas citas y solicitudes aparece antes del calendario; se quitó el banner repetido “Agenda profesional / Mis citas”.
- La creación de nuevas disponibilidades fija la duración de cada cita en 60 minutos y ya no muestra un control para modificarla; editar un cambio de franja existente conserva su campo de duración.
- Al cambiar una franja guardada, el formulario aparece en un diálogo modal nativo; Escape y Cancelar lo cierran y se conserva el retorno de foco.
- En la configuración del consultorio solo se expone la dirección: tras guardarla el campo queda bloqueado, con opción explícita de cambiarla y cancelar cambios.
- El precio sigue el mismo patrón de valor guardado bloqueado con “Cambiar precio” y Cancelar; se quitaron las etiquetas visibles sobre los campos, conservando sus nombres accesibles.
- Verificados `npm --prefix frontend run test:agenda`, `lint` y `build`; el build conserva el aviso de chunk mayor de 500 kB.
- 14 nov 2026: `TallerDetalle.jsx` suma flechas ↑↓ de reorden y, en cursos Cerrado, muestra aviso de historial congelado, oculta toda edición (datos, crear/editar/habilitar/eliminar ficha, recursos, reorden) y ofrece "Crear nueva edición" (`duplicateWorkshop` → `POST /api/v1/workshops/{id}/edicion`).
- 14 nov 2026: decisión con la clienta: el reorden es **solo flechas ↑↓**; se quitó el asa de arrastre por redundancia. No reintroducir el drag HTML5 (`arrastrando`, `sobre`, `soltarActividad` ni `IconGripVertical` quedaron eliminados a propósito).
- 15 nov 2026: `TallerDetalle.jsx` suma el botón «Exportar a PDF» (dossier de auditoría): visible siempre (también en Cerrado), muestra «Abrir en Drive» y la fecha de la última generación cuando `taller.dossier_generada_en` existe. La regeneración automática del dossier es del backend; el frontend solo tiene el botón manual (`exportDossier` → `POST /api/v1/workshops/{id}/dossier`).

## Decisiones y errores a evitar
- Mantener el lenguaje visual de NURA y la zona IANA local en las horas.
- En `TallerDetalle.jsx` la bandera `cerrado` (taller Cerrado) oculta controles de escritura; el backend también lo rechaza con 409. No volver a mostrar el borrado de fichas en cerrado.
- Los vencimientos, permisos y conflictos son autoridad de la API; tras error de red no reintentar escrituras automáticamente.
- No presentar una cita pendiente como confirmada ni un retiro de Meet como finalizado si requiere verificación.
- No editar cambios paralelos del backend al trabajar en la agenda.
