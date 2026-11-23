# Verificacion de citas, pagos, Meet y cursos

Fecha: 21 de noviembre de 2026. Codigo comprobado: 23e2090 (develop).
Pagina: https://nura-phi-orcin.vercel.app
Produccion Drive: dpl_4vkGbtBkhnSXP55Y6gPJjA9iWgt4, READY.

| Area | Evidencia | Resultado |
| --- | --- | --- |
| Agenda | 162 unittest, con PostgreSQL desechable e integracion de reservas, disponibilidad, pagos, conflictos, vencimientos, cancelacion, contrapropuestas y reagendas | PASS |
| Cursos | 25 pruebas con base temporal unica y Drive simulado: permisos, fichas, recursos, evidencias, chat, cierre, nueva edicion y dossier | PASS |
| Actividades y pagos | Catalogo publicado/borrador/cerrado, horarios, precio, enlaces privados, cupo, reservas, comprobante privado, reemplazo y confirmacion | PASS |
| Recordatorios | Inscripcion confirmada, publicacion, zona, HTML, concurrencia, migracion repetible y fallos SMTP simulados | PASS |
| Tareas privadas | 4 pruebas backend, tareas publicas sin Bearer 401 y simulacion autorizada 200 | PASS |
| Interfaz | Lint, build y 7 pruebas de agenda; navegador publicado: acceso incorrecto/correcto, agenda, actividades y cierre, sin errores JavaScript | PASS |
| Movil | Agenda con escenarios simulados en 320, 390, 600 y 1440 px, sin desbordamiento | PASS |
| Drive real | Curso tecnico privado, subir PNG desde API publica, descargar con SHA-256 identico, acceso anonimo 401 y permisos privados | PASS |
| Meet real | Cliente de NURA con token organizador: evento marcado prueba, sin invitados; enlace verificado y evento retirado | PASS |
| Correo real | Vercel envio exactamente un recordatorio al destinatario autorizado; Gmail lo acepto; registro enviado y segunda simulacion sin pendiente | PASS SMTP; recepcion pendiente del usuario |

## Alcance y limpieza

- Los pagos se probaron con comprobantes ficticios. No se realizaron transferencias bancarias ni se modificaron pagos de personas reales.
- Las pruebas de negocio de agenda y cursos usaron PostgreSQL temporal y servicios externos simulados. Esto incluye casos de concurrencia y permisos; no supone una garantia sobre toda situacion futura.
- La prueba real de Meet comprueba cliente y autorizacion de Google. La coordinacion de cola/worker se comprobo con Google simulado; no se cambio una cita real para esta prueba.
- Drive se comprobo desde la API desplegada. No se comprobo un consentimiento Google interactivo de una cuenta externa nueva durante esta verificacion.
- Curso de Drive y curso de correo tecnicos retirados; carpeta tecnica de Drive en papelera recuperable; evento tecnico eliminado. Cuentas, pacientes, citas y contenido anteriores conservados.
- Schedules nura-agenda y nura-recordatorios activos en Produccion cada 30 minutos. Se conserva la demora aceptada para el plan gratuito.
- La aceptacion de Gmail no confirma bandeja de entrada: se solicito al usuario comprobar entrada/spam. No se envio un segundo correo.
- Build completo; persisten avisos de tamano de bundle y deprecacion Starlette/httpx, sin fallos de ejecucion observados.
- Logs, autorizaciones y metadatos sensibles permanecen fuera de Git, en la carpeta privada. No guardar valores de entorno en este informe.
