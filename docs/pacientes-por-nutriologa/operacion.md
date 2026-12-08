# Pacientes por nutrióloga

Estado: versión de publicación autorizada el 7 de diciembre de 2026. Se conserva la demo aislada descrita abajo.

## Funcionamiento

PACIENTES_POR_NUTRIOLOGA=1 activa el aislamiento. Apagado por defecto, conserva la regla histórica de una sola nutrióloga. Requiere aplicar backend/migrations/034_pacientes_por_nutriologa.sql en la base auth del entorno elegido. No contiene asignaciones automáticas ni modifica datos existentes. No habilitar en producción sin decidir asignaciones y preparar respaldo/migración.

El administrador puede asignar una paciente sin responsable a una nutrióloga activa. Dos asignaciones simultáneas no transfieren el expediente: una se acepta y la otra recibe 409. Repetir la misma asignación es idempotente. Esta versión no incluye transferencias ni atención compartida. Desactivar una profesional no reasigna sus pacientes.

El listado y los accesos directos de pacientes, datos generales, expediente, mediciones, consultas, notas, borrado de notas, diario y resumen IA comprueban la asignación en el servidor. Una paciente ajena o sin asignar devuelve 404; una cuenta inactiva o con otro rol no obtiene acceso. El asistente también filtra conteos y nombres. La agenda mantiene las citas propias de cada profesional; el catálogo de la paciente y las solicitudes nuevas se restringen a su responsable. No se migran ni transfieren citas antiguas.

Los permisos profesionales de comunidad y actividades no cambian. No se inicia ningún worker ni emisor de correo, Drive, IA o Meet real en esta demo.

## Abrir la demo

URL: http://localhost:5173

Todas estas cuentas son ficticias y usan la contraseña Demo-local-2026!:

- ivonne@demo.local: ve a Ana.
- veronica@demo.local: ve a Beatriz.
- admin@demo.local: Pacientes permite asignar a Carla, inicialmente sin responsable.
- ana@demo.local, beatriz@demo.local y carla@demo.local: pacientes ficticias.

Se pueden abrir dos pestañas del mismo navegador e iniciar cada profesional en una. Entrar en Pacientes, abrir el expediente y la pestaña Diario. Las listas son diferentes y la sesión se conserva al recargar.

Para probar la asignación, entrar con admin@demo.local, abrir Pacientes, elegir nutrióloga para Carla y pulsar Asignar paciente. Actualizar Pacientes en la cuenta elegida; Carla aparecerá allí, no en la otra.

## Entorno aislado y reinicio

Bases locales nuevas: nura_multi_demo_auth, nura_multi_demo_patients, nura_multi_demo_diary y nura_multi_demo_schedule. Se copiaron únicamente esquemas de las bases locales originales; no se copiaron filas ni datos de Neon. La configuración está en la carpeta privada NURA-secretos/multi-nutriologa-local.json. No guardar ese archivo en Git.

Las bases ya están preparadas. No volver a ejecutar preparar_demo.py sobre ellas: el preparador se niega a sobrescribir datos. --resume solo admite continuar sobre esquemas enteramente vacíos después de un fallo inicial.

Desde la raíz del repositorio, usar tres terminales para reiniciar:

    backend\.venv\Scripts\python.exe docs\pacientes-por-nutriologa\iniciar_demo.py api

    backend\.venv\Scripts\python.exe docs\pacientes-por-nutriologa\iniciar_demo.py agenda

    npm.cmd --prefix frontend run dev

Los puertos son 8000, 8001 y 5173. Mantener Docker/PostgreSQL local encendido. El iniciador comprueba host local y prefijos de las cuatro bases antes de arrancar. No modifica los .env habituales ni requiere servicios externos.

## Verificación realizada

- 64 comprobaciones HTTP reales sobre las bases ficticias: ambos roles activos, filtros/búsqueda, lectura y escritura cruzada denegada, diario por paciente, notas, IA, asistente, catálogo y nueva solicitud a profesional ajena.
- Asignación administrativa: validación de rol/tipo, repetición idempotente, conflicto de transferencia y concurrencia con una sola ganadora.
- Edge 390 y 1440 px: dos pestañas con profesionales diferentes, expedientes y diarios propios, recarga sin intercambio de sesión. Asignación desde administrador móvil.
- Regresión con modo apagado: diary_smoke_test.py y los 9 casos de chatbot_smoke_test.py aprobados en pruebas aisladas.
- Lint y build aprobados. Advertencia previa por tamaño de bundle.

Pruebas reproducibles: probar_demo.py (requiere el estado inicial de las cuentas ficticias) y frontend/tests/pacientesPorNutriologa.browser.cjs (Playwright/Edge). La prueba de navegador asigna a Carla; restaurar únicamente su asignación de demo antes de repetir la prueba inicial. Los permisos de denegación se comprobaron con HTTP real, no solo ocultando botones.

Pendientes antes de publicar: decidir responsable para las pacientes existentes, criterios de asignación y cambio de profesional, revisión de historial/citas previas y aceptación funcional. Nunca ejecutar una migración sobre Neon como parte de esta prueba local.


## Activación en producción (7 de diciembre de 2026)

El propietario confirmó conservar las 13 pacientes existentes con Ivonne Gonzales y dejar a Verónica sin pacientes hasta nuevas asignaciones administrativas. La migración 034 se aplicó a auth_db después de un respaldo completo privado y un ensayo sobre el esquema restaurado sin datos personales (se omitieron solo metadatos pg_attver de Neon incompatibles con PostgreSQL local). La asignación inicial se ejecutó en una transacción serializable. No se cambiaron cuentas, contraseñas, citas ni expedientes.

Se habilita PACIENTES_POR_NUTRIOLOGA=1 únicamente en Production. Las cuentas y contraseñas de demo no se crean en Neon. Para pacientes nuevos, el administrador debe hacer la asignación; Agenda muestra un aviso si falta una responsable activa. No hay transferencias automáticas.

Antes de volver a modo legado debe quedar una sola nutrióloga activa; de lo contrario reaparece el bloqueo anterior. El respaldo no se restaura sobre datos nuevos indiscriminadamente. Una reversión de código conserva la tabla de asignación para no perder el trabajo administrativo.


Publicación comprobada: commit c5f0524, despliegue dpl_EHNRDe1iGWZ8UEsYgrLb1cDxEb9g en estado READY y dominio principal actualizado. Verificación HTTP real: listado profesional 13/0, acceso a expediente/notas/consultas ajenos 404, diario vacío para la profesional sin asignación, administrador con 13 asignaciones correctas, catálogo de paciente limitado a su responsable, anónimo 401 y paciente sin privilegios 403. No se realizaron escrituras de prueba ni se publicaron las cuentas de demo.
