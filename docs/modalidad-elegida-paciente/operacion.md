# Modalidad elegida por la paciente

Decisión actualizada el 7 de diciembre de 2026. Sustituye el flujo anterior donde solo la profesional elegía la modalidad.

1. La paciente elige especialista, fecha y horario; luego elige Presencial o En línea entre las modalidades disponibles para ese horario. Si solo hay una disponible, queda preseleccionada.
2. La API exige modalidad explícita y rechaza omisión, por_definir o valores desconocidos. Presencial requiere consultorio configurado. La solicitud sigue pendiente: elegir modalidad no confirma la cita ni habilita Meet.
3. La profesional ve la modalidad solicitada preseleccionada y puede aceptarla o cambiarla al responder. El servidor conserva las validaciones de consultorio, identidad, vigencia y tarifa.
4. La paciente ve la modalidad finalmente aceptada. Si hay costo, continúa la revisión manual del pago. Meet se prepara en el punto previsto del flujo de citas virtuales; no al solicitar. Las solicitudes antiguas sin modalidad siguen requiriendo que la profesional la elija al aceptar.

No requiere migración. No se cambian citas ni pagos existentes. Se retiró la segunda línea duplicada de fecha/modalidad en la tarjeta de solicitud profesional.

Verificación: 25 pruebas de creación/aceptación, integración real de Agenda en contenedor PostgreSQL temporal, 14 pruebas Node y cuatro recorridos Edge 390/1440 px (solicitud presencial o virtual, elección preseleccionada y cambio en ambos sentidos). La prueba de navegador intercepta todas las operaciones de negocio; no crea citas ni manda avisos reales. Lint/build aprobados, con advertencia anterior de tamaño del bundle.
