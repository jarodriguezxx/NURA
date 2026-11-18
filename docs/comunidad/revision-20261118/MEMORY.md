# Revisión Comunidad · 18 nov 2026

- Trabajo autorizado en `NURA-facebook-review`, sin trasladar `prueba-jaime`.
- Implementados requisitos R1–R9: Facebook sin banner y nueve/página; revisión previa
  de publicaciones/comentarios/ediciones; etiquetas opcionales y campana interna privada.
- Rechazos ajenos: solo `{id, estado: "NoDisponible"}`. No enviar metadatos ocultándolos
  únicamente con CSS; el motivo se consulta exclusivamente con la sesión del destinatario.
- Pendientes no aceptan apoyos, reportes ni conversaciones. Solo su autor y nutrióloga
  activa leen su contenido; todas las cuentas, también especialistas, pasan por revisión.
- La migración 022 cambia defaults/checks y permite etiqueta nula sin tocar filas previas.
  Bootstrap 24 equivalente; ambos migradores de Foro/Moderación aplican 008/016/017/022.
- 18 nov: autorización posterior para respaldar/aplicar 022 y arrancar. Dump privado
  en `nura-foro-respaldo-20261118-141722-786769` (temporal externo), restauración aislada
  y conservación de filas/estados/fijadas/secuencias comprobadas. No repetir la migración al arrancar.
- Campana consulta cada 30 s visible y al recuperar foco; no email/push ni tiempo real.
- Decisión, evento, resolución de reportes y aviso se escriben en una transacción; versiones
  y locks impiden decisiones dobles. Las notificaciones leídas conservan el motivo privado.
- Pruebas finales: build/lint/smoke, 35 Facebook, 7 Node agenda y 46 integración
  PostgreSQL con cuatro scripts Edge PASS; cursos/PDF, Actividades/pagos, diario/reseñas incluidos.
- Primer recorrido detectó un campo `siguiente` ausente en la respuesta de comentarios;
  corregido en el modelo y comprobado en navegador. No perderlo al ampliar los esquemas.
- Las pruebas de decisiones esperan la retirada de la tarjeta: dos mensajes de estado
  pueden coincidir momentáneamente; no seleccionar un aviso ambiguo como prueba de guardado.
- Implementación original sin cambios de configuración privada; documentos/memorias previos intactos. Publicación posterior autorizada únicamente en `social_done` desde develop: ver `../SOCIAL_DONE.md`.
- Frontend/API/Agenda 5173/8000/8001 y PostgreSQL HTTP 200; Foro/avisos/permisos
  verificados por lectura, Facebook real con cuatro posts. Workers apagados, sin siembra.
