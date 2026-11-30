# Comprobación de flujos — 29 noviembre 2026

Versión base: develop 1016415. Pruebas sin alterar citas, pagos ni expedientes de producción. Las bases temporales se retiraron al terminar; Google, SMTP, Drive y proveedores de IA se simularon en las pruebas de cambios.

## Resultados aprobados
- Agenda: 168 pruebas, incluyendo PostgreSQL aislado, disponibilidad, solicitudes, pagos, plazos, reagendas, cancelación, preparación/retiro de Meet y avisos.
- Perfil: 16; cursos: 37; asistente: 9; suscripción calendario: 9; Google Calendar personal: 17; resumen cloud: 9; Facebook: 35; cloud smoke: 4; frontend Node: 60. Total de estos conjuntos: 364 pruebas aprobadas.
- Smoke de autenticación: acceso, cookie, restauración, revocación/logout, perfiles, JWT y CORS.
- Recordatorios: migración repetible, elegibilidad, concurrencia, errores inciertos y SMTP TLS simulado.
- Actividades: catálogo, cupos, reservas, comprobantes, fechas de pago, apertura/cierre y snapshots; Diario: CRUD, pacientes, expediente, notas por cita, borrado, resumen y aislamiento.
- Navegador con APIs ficticias: panel de día en 32 vistas más cambio de tamaño/vacío/error; reagenda rechazada en ambos perfiles; asistente en 6 vistas; eliminar curso en 2; calendario personal en 2; borrar nota en 2; Diario/perfil/Agenda del paciente en 6 vistas claro/oscuro y perfil profesional oscuro en 2. Flujos del Diario incluyen validación, recuperación de errores y guardado ficticio.
- Producción: ambas APIs y configuración Google devuelven JSON; sin sesión se deniega acceso; cuenta técnica consulta perfil/transferencias/cursos/calendario por intervalo/pacientes/Diario/Agenda/publicaciones fijadas/asistente; logout revoca el token. El catálogo de especialistas se restringe correctamente al rol paciente. No se imprimieron respuestas con información personal.

## Ajustes derivados
- Aviso bancario del perfil profesional: contraste insuficiente en tema oscuro; texto cambiado a ámbar claro, comprobado a 390/1440 px.
- Pruebas de interfaz actualizadas al menú de cuenta, botón actual del Diario y apertura de Solicitudes y cambios después de actualizar la Agenda.
- Medición de scroll del panel al comenzar el gesto y considerando el máximo real cuando la página se acorta; se conserva foco/selección y se desbloquea el fondo.
- Comprobador de contraste reconoce OKLCH además de RGB.

## Límites
No se repitió consentimiento real con Google ni se crearon eventos/reuniones, subieron archivos a Drive o enviaron correos reales. Tampoco se efectuaron transferencias bancarias. La aprobación automática no garantiza ausencia de errores fuera de los casos comprobados.

Los conjuntos de calendario deben ejecutarse en procesos separados; Google Calendar: `python -m unittest google_calendar_smoke_test.GoogleCalendarTest`, para evitar ejecutar la clase base importada y reutilizar claves de pruebas. La suite de cursos tuvo un error transitorio de conexión local al ejecutar varias suites simultáneas; la repetición independiente de sus 37 casos pasó completa.

## Cambios concurrentes al cerrar la revisión
El remoto recibió c1c64e0 y 53ae42b durante las pruebas. Incluyen cambios de Inicio/pagos y la nueva migración 032_actividades_pago_automatico.sql; no forman parte del alcance validado 1016415. La corrección de contraste y pruebas quedan en el commit local de revisión; no se forzó el push rechazado ni se publicó código nuevo sin revisar su migración. Se requiere una revisión aparte de esos avances antes de afirmar que develop completo pasó estas pruebas.
