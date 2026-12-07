# Resultado y forma de probar

## Implementación local
- Se reutiliza taller.hora_inicio: no hay migración ni actualización de registros reales.
- El formulario exige fecha y hora del curso. Las sesiones siguen siendo independientes y no pueden empezar antes.
- Límite efectivo: menor entre la reserva, el periodo de pago y el inicio del curso menos dos horas (America/Mazatlan). El instante exacto del cierre ya está fuera de plazo.
- Las reservas anteriores se consultan con ese tope si el curso tiene hora. Los cursos antiguos sin hora conservan su regla anterior hasta que la nutrióloga indique una, sin inventar horarios.
- Carga/reemplazo se validan nuevamente en la escritura SQL; una pestaña abierta no evita el cierre. La interfaz refresca su estado al límite, cada 30 segundos y al enfocar.
- Los comprobantes recibidos a tiempo siguen en revisión y la nutrióloga puede aprobarlos después del cierre. Pedir reemplazo después del cierre no concede más tiempo.

## Comprobaciones
- 19 pruebas Python de inicio/cierre: incluyen 4 pruebas con PostgreSQL temporal sobre reservas legadas, carga fuera de plazo, conservación de revisión y reemplazo después del cierre.
- 5 pruebas Node de validación de fechas y horas.
- actividades_smoke_test.py y pruebas_fechas_pago.py: catálogo, solicitudes, capacidad, reserva, apertura, comprobante privado, reemplazo, aprobación manual y snapshots, en PostgreSQL temporal con Drive simulado.
- smoke_test.py de autenticación correcto. Lint/build correctos, con aviso ya existente de tamaño de bundle.
- No se ejecutaron transferencias bancarias ni servicios Google reales. No se publicó ni se modificó Neon.

## Cómo probar manualmente
1. En una instalación local con cuentas y base de pruebas, crear un curso de pago con fecha y hora; programar sus sesiones a partir de ese inicio.
2. Si comienza a las 17:00 de Mazatlán y el último día de pagos es ese mismo día, el formulario muestra cierre a las 15:00.
3. Solicitar acceso como paciente y aprobar la reserva como nutrióloga. Consultar el pago: debe mostrar el límite exacto.
4. Antes del límite, adjuntar un comprobante ficticio: queda en revisión sin dar acceso. La nutrióloga puede revisarlo aun después del límite.
5. Para comprobar el cierre sin esperar horas, usar otro curso de prueba que empiece en unas dos horas y dos minutos. Esperar esos dos minutos con la pantalla abierta: debe cerrarse la carga. Un intento directo posterior también devuelve 409.
6. Editar un curso antiguo sin hora e indicar su hora real para activar la nueva regla. No usar pacientes o comprobantes reales en estas pruebas.

## Integración del 7 de diciembre
- Integrado develop remoto a4c7772 conservando sus mejoras de calendario, zona horaria, avisos, archivos y validaciones.
- Resueltos conflictos de pagos: se conserva el cierre solicitado de dos horas, el inicio del curso independiente de sesiones y la revisión manual; no se recupera el interruptor automático ni la regla remota de tres horas.
- 72 pruebas Node, 19 Python, flujo HTTP de actividades en PostgreSQL desechable, smoke de acceso y formulario Edge a 390/1440 px correctos. Corregido reloj fijo de una prueba histórica y título duplicado del formulario.
- Sin migraciones ni cambio de cuenta de Google.
