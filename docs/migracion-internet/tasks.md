# Tareas

- [x] Inventariar bases reales y generar respaldos privados verificables.
- [x] Verificar Neon Free, vinculacion y conexion directa privada.
- [x] Adaptar TLS y sesiones SQLAlchemy a funciones sin conexion local.
- [x] Preparar configuracion de tres servicios y tareas HTTP con secreto.
- [x] Copiar las bases a Neon y comparar esquema, filas y secuencias.
- [x] Adaptar y comprobar los limites de archivos.
- [x] Probar acceso, permisos, datos y archivos en Preview; Drive/IA y login Google interactivo quedan documentados aparte.
- [x] Configurar y probar ejecuciones periodicas gratuitas en Preview (activacion en Produccion pendiente del corte).
- [x] Detener emisores locales, verificar coincidencia final de datos y activar la publicacion.
- [x] Verificar acceso con APIs/tuneles locales detenidos y documentar limites pendientes.

## Comprobacion Preview, 20 de noviembre de 2026

- URL: https://nura-m2m5pynhe-nura-f83c.vercel.app (dpl_FwbX8mrKVt5iXXFSnCynGveJb9gi). Produccion conserva dpl_Hbx7xw8R1zAeuwvaKm2Mqghvzjfw.
- API principal y Agenda /health: 200; Agenda /health/db: 200 contra Neon.
- Contrasena incorrecta: 401; acceso correcto y perfil: 200. Expedientes, diarios profesionales, actividades, citas, disponibilidad, tarifa, consultorio y Facebook autenticados: 200.
- Paciente sintetica: registro 201; acceso y consultas de diario, actividades, citas y especialistas 200; acceso profesional denegado 403. Cuenta temporal retirada al terminar.
- PNG pequeno guardado y recuperado con SHA-256 identico; archivo mayor de 4 MiB rechazado 413.
- Tareas privadas sin secreto: 401 en ambas APIs; simulacion autorizada: 200 sin enviar correos ni crear eventos.
- Configuracion Google: 200; challenge desde el origen publico autorizado: 200 con cookie HttpOnly; origen ajeno: 403. Falta validar el inicio de sesion interactivo en el dominio definitivo.
- Agenda necesita python-multipart en sus propios requisitos, aunque el entorno virtual local compartido ya lo tenga. Corregido y comprobado en Vercel.
- Para Preview se empaquetaron los servicios bajo frontend/ sin cambiar ajustes compartidos del proyecto. La publicacion definitiva debe seleccionar la raiz del repositorio para usar vercel.json.
- Pendientes: prueba real de correo y Meet desde la nube, programacion automatica, verificacion final de Drive, sincronizacion final sin escrituras locales y autorizacion de configuracion en Produccion.
- Schedules beta permite ejecuciones cada 15 minutos en Hobby, con ventana de 15 minutos y maximo 5000 ejecuciones mensuales. Se consulto la preferencia entre programacion con demora en Vercel o programador externo gratuito; no se activo ninguno.

- Navegador Edge: login incorrecto rechazado, login correcto, Agenda, Actividades y cierre de sesion PASS sin errores JavaScript. Google interactivo en Preview devuelve origen no autorizado (el dominio aleatorio de Preview no esta registrado); esto no acredita un login Google completo.
- Drive: no existen GOOGLE_DRIVE_* ni GOOGLE_SERVICE_ACCOUNT_* en el .env local. No se transfirieron credenciales inexistentes. DRIVE_MODE=real evita simular exito en la nube; subida real de materiales pendiente de autorizacion OAuth de Drive.

## Vercel Schedules, 20 de noviembre de 2026

- Eleccion del usuario: todo en Vercel, con demora aceptada. Configuradas nura-agenda y nura-recordatorios cada 30 minutos, America/Mazatlan, jitter Hobby de 15 minutos.
- Preview: https://nura-9riov5p1h-nura-f83c.vercel.app (dpl_9YSyicDkvqm4Gu91ThCvze2Amtni). Dos tareas estaticas registradas en el selector de usuario CLI, no Produccion.
- NURA_CLOUD_JOBS_MODE debe ser exactamente enabled para efectos reales. Ausente, vacio o cualquier otro valor simula. Las tareas locales existentes no dependen de este ajuste.
- Pruebas: 4 tests de API principal y 5 de Agenda PASS; ambas rutas publicadas responden 200 con simulacion=true aun sin parametro simular.
- Invocacion manual a traves de Vercel Schedules: ambas succeeded, 0 errores. IDs schx_06G9F3KS8VVTMCRCW92DQWCGPZ y schx_07B0V3TTQAG4AM5SVWKN85A9DR. No se enviaron correos ni se crearon eventos.
- Horarios Preview habilitados por una hora para la comprobacion; vencen automaticamente. Produccion tiene 0 tareas y conserva su despliegue anterior.
- Al cortar: detener emisores locales, sincronizar, copiar configuracion autorizada a Produccion, establecer NURA_CLOUD_JOBS_MODE=enabled y desplegar. Verificar ejecuciones y pausar el selector Preview para evitar consumos innecesarios.

## Recuperacion temporal de produccion

- Cloudflare retiro ambos tuneles mientras sus procesos seguian ejecutandose: Unauthorized: Tunnel not found. Las APIs locales estaban sanas y Preview de Vercel devolvia 200.
- Renovados los dos tuneles autorizados y actualizado exclusivamente frontend/vercel.json; commit 3a41007 en origin/develop. Publicacion directa de emergencia dpl_FpCrap7b6mEoBpcG2HsiEj3t9xbr, seguida por despliegue Git.
- Sitio publico: Google config 200, challenge 200 con cookie Secure/HttpOnly, /backend/health y /agenda-api/health 200. Edge: acceso correcto/incorrecto, Agenda, Actividades y logout PASS; sin errores JavaScript ni fallos API inesperados.
- Esta recuperacion mantiene las bases locales; no activa Neon en Produccion ni resuelve la dependencia permanente de los tuneles. Se solicito autorizacion especifica para configuracion y corte a Produccion.

## Preparacion del corte autorizado

- Autorizacion especifica recibida para transferir las credenciales a Produccion, pausar la instalacion local y activar APIs/Neon. El usuario eligio conservar las contrasenas actuales.
- 33 variables de Produccion preparadas, incluidos datos de transferencia y NURA_CLOUD_JOBS_MODE=enabled. Credenciales fuera de Git.
- Respaldadas las seis bases locales en carpeta privada, con formato PGDMP y huellas verificadas. Comparacion previa: datos de negocio identicos entre Neon y Docker; solo difieren nonces efimeros de Google. Comparar de nuevo con emisores pausados antes de activar.
- Compilacion de Produccion preparada por API (sin asignacion de dominios): dpl_J7rkG45hW7X32kXUhwm2HFW6utpA. Health de ambas APIs, conexion a Neon y configuracion Google: 200 JSON.
- La compilacion por CLI dpl_AAZVXKA7SWFrCb3fqtxE7EMEXGhU devolvia HTML en las rutas API; no promoverla. La ruta por API funciona. Verificar tambien el despliegue Git desde la raiz antes de promover.
- Comprobaciones finales de codigo: frontend lint, 7 tests y build PASS; autenticacion smoke y 4 tests de tareas PASS. Agenda: 5 tests cloud PASS; suite integral previa 161 PASS antes de la proteccion adicional de simulacion.

## Corte completado

- Codigo 00231b8 en origin/develop; Produccion dpl_EQvq4E5t2Lrz68K5WFAtZkptVzDJ, https://nura-phi-orcin.vercel.app. Raiz del proyecto vacia para los tres servicios; autoAssignCustomDomains=true restaurado para futuras publicaciones.
- Tras pausar APIs y emisores locales, las seis bases coincidian en todos los datos de negocio. Solo diferian nonces temporales de Google. Secuencias ya coherentes: 0 ajustes. Tablas sobrescritas: 0. Respaldo final privado legible y verificado. Contrasenas conservadas por instruccion explicita.
- Cuatro tareas locales deshabilitadas y ambos tuneles retirados; Docker y todas sus bases conservados. No apuntar emisores locales al respaldo antiguo ni sobrescribir Neon con Docker.
- Produccion: dos Schedules activos cada 30 minutos en America/Mazatlan, jitter 15 min. Invocaciones reales schx_6Q06Y3E6V3QSYA6GWDMMZVFHN5 (Agenda) y schx_3ZCY51W0DY5DEHENSW8G2V3259 (recordatorios), ambas succeeded con 0 errores de ejecucion. Las dos tareas CLI de Preview quedaron inactivas.
- Verificacion sin servidores ni tuneles locales: /backend/health, Google config, /agenda-api/health y /health/db devuelven 200 JSON. Edge: login incorrecto 401, acceso correcto, Agenda, Actividades y logout PASS sin errores JavaScript.
- Prueba de escritura real: cuenta sintetica registrada via dominio publico y localizada directamente en Neon, PNG guardado/recuperado con hash identico; diario, actividades, citas y especialistas 200; acceso profesional de paciente 403. Cuenta, perfil auxiliar y archivo sinteticos retirados al terminar.
- Simulaciones finales: 0 recordatorios pendientes/revision, 0 Meet en preparacion. Esto verifica procesamiento de colas sin pendientes; no acredita envio de un nuevo correo ni creacion de un nuevo Meet en esta comprobacion.
- Pendientes aceptados: autorizar Drive real y alternativa a Ollama para resumen IA. El inicio Google interactivo debe comprobarlo el usuario con su cuenta; configuracion, challenge y origen publicos ya verificados.
