# Requisitos: microservicio de agenda y citas

Estado de referencia: 7 de noviembre de 2026. Este documento distingue requisitos acordados, comportamiento implementado y propuestas pendientes de definición. Las decisiones de especialistas, nombres en agenda, límite de citas y CORS de la etapa 2A ya están acordadas; su implementación sigue pendiente. El detalle del trabajo está en [TASKS.md](TASKS.md); la configuración y los endpoints actuales están en [README.md](README.md). El cierre de la etapa 1 consta en [REPORT.md](REPORT.md).

## Objetivo y alcance

Desarrollar un servicio backend independiente en Python/FastAPI que permita administrar disponibilidad y registrar y consultar citas en PostgreSQL. La primera etapa incluye identidad, seguridad, disponibilidad, excepciones, consulta de horarios y creación/consulta de citas con protección contra reservas dobles.

La primera etapa **no incluye** cancelación ni reagendamiento de citas, cambios de frontend, notificaciones ni nuevas funcionalidades clínicas. La cancelación y el reagendamiento se consideran para una segunda etapa; algunas reglas de plazo ya están acordadas más abajo, pero el flujo completo sigue pendiente. El servicio es un desarrollo local y no debe presentarse como listo para producción.

El contexto general incluye RF-07 y RF-08 en `contexto-proyecto-nura.md`; este documento acota qué partes se harán en cada etapa. No debe interpretarse el contexto como evidencia de que dichas funciones ya existan.

## Requisitos de primera etapa

### Identidad y acceso

**REQ-01 — Servicio independiente.** Agenda se ejecutará como proceso FastAPI separado de la API principal y utilizará las bases configuradas sin introducir secretos en archivos versionados.

**REQ-02 — Autenticación.** Las operaciones de agenda que administran o consultan recursos protegidos exigirán un JWT persistente válido, verificable en servidor. Agenda y la API principal deberán contar con una configuración compatible; ante configuración ausente o fallo de identidad, el acceso fallará de forma cerrada. Los tokens de modo demo no representan identidades persistentes de agenda.

**REQ-03 — Especialista.** La identidad de especialista se resolverá desde la cuenta autenticada y su registro activo, sin asumir que `id_usuario` y `id_especialista` son iguales. Cada especialista podrá administrar su propia disponibilidad y consultar sus propias citas; no podrá acceder a recursos protegidos de otra persona.

**REQ-04 — Paciente.** La identidad de paciente se resolverá desde la cuenta autenticada y un único registro vinculado en `patients_db`, sin confiar en un `id_paciente` enviado por el cliente. Si no existe vínculo o hay más de uno, no se elegirá ni creará automáticamente un registro; se devolverá un error controlado. Cada paciente podrá crear y consultar únicamente sus propias citas.

**Vinculación acordada:** un operador local con acceso a las bases podrá ejecutar un comando explícito por `id_usuario` verificado. Por defecto solo diagnostica; escribir requiere `--aplicar`. Si ya existe un vínculo único, no lo modifica; ante duplicados se detiene sin elegir ni borrar registros. Una restricción de unicidad deberá impedir duplicados concurrentes. El registro de cuentas y la autenticación no crearán pacientes automáticamente.

### Disponibilidad y excepciones

**REQ-05 — Disponibilidad.** La especialista podrá establecer y consultar sus propias franjas para fechas concretas, con varias franjas en una misma fecha. También podrá repetir una franja seleccionando días de la semana y un período de inicio y fin. Cada fecha resultante se guardará por separado y las franjas de una repetición tendrán una referencia de grupo opcional. Si una fecha entra en conflicto se guardarán las fechas válidas y se informará cuáles no se guardaron y el motivo. No existe un horario semanal obligatorio: solo serán disponibles las fechas y franjas que ella establezca. Si una fecha no tiene franjas establecidas, será no disponible automáticamente. Se validarán fechas, horas y duración; la consulta de horarios para pacientes no otorgará permisos de administración.

**REQ-06 — Excepciones existentes.** Actualmente la especialista puede registrar y consultar excepciones de su propia agenda. En el esquema actual, un día bloqueado no lleva horas; un horario especial requiere hora inicial y final locales y ordenadas. Se permite una excepción por especialista y fecha; intentar duplicarla devuelve conflicto sin sobrescribirla. Debe revisarse cómo encaja esta función con la nueva disponibilidad por fechas, sin borrar ni reinterpretar datos existentes automáticamente.

**REQ-07 — Horarios efectivos.** El paciente vinculado podrá consultar bloques libres de una especialista activa mediante `GET /api/agenda/horarios`. Se usan las franjas nuevas, con bloques de su duración contados desde el inicio; se omiten los sobrantes y los inicios pasados. Citas pendientes, confirmadas y completadas ocupan el intervalo; las canceladas no. Se descartan bloques que coincidan con citas de la especialista o del propio paciente, incluso con otra especialista, usando intervalos `[inicio, fin)`.

No se publican fechas de franjas nuevas mezcladas con disponibilidad o excepciones anteriores; se excluyen de forma conservadora, sin asignar precedencia ni convertir datos antiguos. La consulta no crea reservas ni bloquea un horario: la creación de citas deberá revalidarlo bajo concurrencia. No devuelve datos ni identificadores de citas ajenas.

**Decisiones pendientes:** definir cómo interactúan las excepciones existentes con franjas por fecha y repetidas, y cómo resolver duplicados o solapamientos. La edición y eliminación de excepciones quedan pendientes; hoy no existen esas operaciones. Los endpoints actuales de excepciones aún no verifican si afectan citas existentes.

**Coexistencia segura implementada:** las nuevas franjas no se mezclan con fechas que tengan disponibilidad o excepciones del modelo anterior para esa especialista: se informa `modelo_anterior_requiere_revision`. Las rutas anteriores rechazan fechas con franjas nuevas. No es una conversión ni una decisión de precedencia; la política de integración y el tratamiento de citas existentes siguen pendientes.

### Zonas horarias

**REQ-08 — Zonas dinámicas.** El servicio deberá soportar usuarios en distintas zonas horarias, sin asumir que la zona del servidor es la del paciente o especialista. La disponibilidad recurrente deberá asociarse a una zona explícita; cada cita deberá representar un instante inequívoco. Se prevé almacenar instantes en UTC y convertir para la zona solicitada.

La especialista indicará una zona IANA explícita en cada solicitud de registro o repetición. Una fecha con hora local inexistente o ambigua, o con una franja que atraviese un cambio de horario, deberá rechazarse e informar el motivo, sin impedir que se guarden las demás fechas válidas de una repetición. El paciente indicará `zona_horaria` IANA en la consulta; las fechas solicitadas son de su calendario y se incluyen bloques que comienzan en ellas, aunque terminen en el día siguiente de su zona. Se devuelven instantes UTC y horas locales con desplazamiento explícito. La detección de zona en el navegador está fuera del alcance de backend.

Límites técnicos iniciales de consulta: entre 1 y 31 fechas inclusivas, hasta 5.000 bloques libres; si se supera el límite se pide reducir el período con 422 y no se entrega una lista truncada. Los límites locales de la consulta deben representar medianoches inequívocas; en caso contrario responde 422 sin adivinar el instante.

### Citas y consistencia

**REQ-09 — Reserva.** Un paciente con identidad vinculada podrá solicitar la creación de una cita solo en un horario permitido, con datos válidos y una modalidad admitida. El paciente se identificará por su sesión; la API no confiará en un identificador de paciente suministrado como prueba de propiedad.

**Decisiones de reserva acordadas:** en la primera etapa, una reserva exitosa quedará confirmada sin un flujo de aprobación manual. La especialista define la modalidad al establecer la disponibilidad; las citas presenciales requieren ubicación y dirección del consultorio. El paciente no proporciona ni sustituye esos datos por su cuenta. Se autoriza desarrollar un comando local explícito para vincular pacientes por cuenta verificada y una migración de unicidad; no eliminar duplicados automáticamente.

Cada franja puede ofrecer presencial, virtual o ambas; el paciente elige solo entre las habilitadas. Incluir presencial exige ubicación y dirección no vacías. Las franjas anteriores no reciben modalidades inventadas: requieren configuración explícita antes de ofrecerse para reservas. No permitir cambios que afecten citas ocupadas; el flujo de reagenda pertenece a la etapa 2.

**REQ-09A — Google Meet (ampliación de primera etapa).** Las citas virtuales deberán contar con una conferencia real creada automáticamente mediante una cuenta organizadora de NURA autorizada. Cada cita tendrá un Meet único; el paciente dispondrá de un acceso estable autenticado de NURA que conduzca a la conferencia correspondiente. No se promete un código de Google permanente ni se reutilizan conferencias entre citas. Para pruebas se pueden utilizar cuentas personales y datos sintéticos. La autorización, el cliente, la cola persistente y el acceso virtual están implementados. Se verificó una prueba técnica real y, con autorización explícita, una reserva virtual real de extremo a extremo: el worker confirmó la cita, Google devolvió un único evento y el enlace coincidió con el entregado por la API. Consultar [GOOGLE_MEET.md](GOOGLE_MEET.md).

Una reserva virtual puede mantenerse **en preparación hasta diez minutos**, reteniendo el horario pero sin confirmación ni enlace ficticio. Se reintenta usando la misma identidad persistida de operación/evento; solo se confirma con Meet válido. Al expirar sin éxito se libera el horario y se conserva información para recuperar o limpiar eventos externos inciertos. La cola, los reintentos y la recuperación deben persistir entre reinicios; no mantener transacciones de base abiertas durante llamadas a Google.

El acceso estable autenticado lista las citas virtuales propias **confirmadas y aún no finalizadas**, tanto actuales como próximas. El paciente elige una cita; no se selecciona automáticamente la siguiente. Sin citas devuelve una lista vacía. La selección y la consulta de cada enlace vuelven a comprobar propiedad y vigencia. Se implementará únicamente la API en esta etapa.

**REQ-10 — Consulta.** El paciente podrá consultar sus propias citas y cada especialista las que le correspondan. Se deberán rechazar accesos ajenos. Los detalles del contrato y de los estados se definirán antes de implementar las rutas.

**REQ-11 — Sin traslapes.** Las reservas no deberán producir traslapes ni reservas dobles. La garantía deberá mantenerse bajo solicitudes simultáneas y ser comprobada con PostgreSQL real; una consulta previa por sí sola no es suficiente.

**REQ-11A — Protección de citas existentes.** Si la especialista necesita modificar una franja con citas afectadas y cumple el plazo mínimo de 3 horas respecto a cada cita afectada, recibirá un aviso y deberá enviar una solicitud de reagenda por cada una. Podrá definir el cambio como pendiente mientras espera las respuestas; la franja y las citas vigentes no cambian por el envío de solicitudes. El cambio solo se aplicará cuando todas las solicitudes se acepten y todas las citas queden reagendadas. Si cualquiera se rechaza, se descarta el cambio de franja; las citas ya reagendadas pueden permanecer así y no se revierten automáticamente. Si no cumple el plazo de 3 horas respecto a alguna cita afectada, se le avisará que no puede modificar la franja. El límite exacto es inclusivo.

Las solicitudes de reagenda y los cambios pendientes pertenecen a la segunda etapa y no existen todavía. Antes de habilitar cambios que afecten citas en la primera etapa, impedir modificaciones inconsistentes; no alterar automáticamente citas ni afirmar que el aviso o el flujo pendiente ya funcionan.

**Para la consulta se acordó:** bloques anclados al inicio de la franja, intervalos `[inicio, fin)`, sin inicios pasados y sin conflictos con citas de especialista o paciente; los estados ocupados están descritos en REQ-07. La preparación virtual también debe retener el horario frente a ambas partes. No se ha acordado un plazo adicional de anticipación para nuevas reservas: no aplicar los plazos de reagenda por suposición ni asumir que el esquema actual ya garantiza reservas sin traslapes.

### Diseño de datos — implementado

- **Franjas concretas:** `franja_disponibilidad` almacena especialista, fecha/hora local, zona IANA, duración, inicio/fin UTC, grupo opcional, modalidades y datos de consultorio. Las rutas `POST`, `GET` y `PUT /api/agenda/franjas` registran, consultan y configuran recursos propios; `GET /api/agenda/horarios` ofrece los bloques libres al paciente. Los contratos están en `README.md`.
- **Repetición acotada:** aceptar días de semana y fechas de inicio/fin; generar y guardar una franja concreta por cada fecha seleccionada, con una referencia de grupo opcional. No sustituir este diseño por expansión de reglas al consultar sin una nueva decisión.
- **Resultados parciales:** las fechas/franjas válidas se guardan y se informan errores individuales. Límites técnicos iniciales: 366 días inclusivos, 32 franjas de entrada y 1.000 candidatos por solicitud. Respuesta 200 con contadores y resultados individuales; entrada inválida 422, fallo inesperado de persistencia 503 con rollback completo. No interpretar esos límites como plazos de reserva. Estos valores y el contrato pueden revisarse antes de integrar el frontend.
- **Zonas y citas:** conservar la zona IANA asociada a la disponibilidad; representar el inicio y fin de una cita como instantes inequívocos. El `TIMESTAMPTZ` actual almacena instantes; la zona de presentación queda pendiente y la política acordada rechaza horas locales inexistentes o ambiguas y franjas que atraviesen una transición.
- **Datos existentes:** la tabla actual guarda rangos y un día de semana, y `excepcion_disponibilidad` permite una excepción diaria. Una migración deberá inventariar rangos, excepciones, solapamientos y citas existentes; no asignar una zona desconocida ni eliminar o transformar excepciones automáticamente sin una política aprobada. Los scripts de inicialización y migración para volúmenes existentes deben mantenerse coherentes y probarse en bases aisladas.
- **Operaciones y concurrencia:** los registros de disponibilidad de la API comparten un bloqueo transaccional por especialista. Las franjas nuevas tienen exclusión de intervalos UTC `[inicio, fin)` por especialista, incluso frente a SQL directo. Se guardan resultados parciales ante conflictos esperados, nunca ante un fallo inesperado de transacción. Las citas vigentes usan exclusiones `[inicio, fin)` por especialista y por paciente, además de bloqueos de la API; las canceladas no bloquean. La preparación virtual retiene el horario y se procesa en una cola persistente con lease y recuperación.
- **Citas:** la migración 007 añade `id_franja`, `direccion`, `operacion_meet`, `evento_meet`, `intentos_meet`, `preparando_desde` y `meet_lease_hasta`, el estado `preparando` y las exclusiones. No convierte citas anteriores ni les asigna modalidades. La migración 006 exige un vínculo único de paciente y se detiene sin borrar duplicados. Los equivalentes para instalación nueva son `docker-init/09` y `10`.

### Persistencia, seguridad y verificación

**REQ-12 — Bases y migraciones.** Los cambios de esquema deben contemplar instalaciones nuevas y una migración para volúmenes existentes. No borrar ni recrear volúmenes de trabajo para actualizar el esquema. Comprobar el estado y respaldar antes de aplicar migraciones a datos existentes.

**REQ-13 — Datos y secretos.** No incorporar credenciales, tokens, archivos `.env`, datos personales ni volúmenes al repositorio. Las pruebas utilizarán datos sintéticos y bases aisladas. No se inventarán funciones clínicas ni permisos que no hayan sido acordados.

**REQ-14 — Pruebas.** Se comprobarán validaciones, identidad y autorización, persistencia, excepciones, zonas horarias, citas y concurrencia. Para PostgreSQL se usarán entornos aislados; además se ejecutarán las comprobaciones generales de `AGENTS.md`.

## Estado implementado y evidencia

- **REQ-01 a REQ-03, base:** servicio independiente y validación persistente de especialistas, con acceso a su disponibilidad propia. La configuración y la migración local de autenticación se verificaron en el entorno de desarrollo; otros entornos requieren revisión propia.
- **REQ-04, integrado:** `patient_identity` verifica el vínculo único y protege horarios, reservas, consulta y acceso virtual. La provisión es un comando local explícito; la migración 006 impide duplicados concurrentes.
- **REQ-05 y REQ-07, integrados para franjas nuevas:** registro por fecha y repetición, configuración de modalidades y consulta de bloques libres, descontando citas, con zonas horarias y acceso verificado. **REQ-06, parcial:** las excepciones anteriores se preservan sin conversión ni edición/eliminación; sus fechas no se publican como oferta nueva.
- **REQ-08, integrado en registro, consulta y reserva:** se guardan zona e instantes UTC, se rechazan errores temporales al registrar y se convierten los bloques y citas a la zona solicitada.
- **REQ-09 a REQ-11, implementados:** reserva presencial/virtual, confirmación inmediata o preparación virtual acotada, consulta propia, acceso virtual y exclusiones PostgreSQL por especialista y paciente. Probados con HTTP simulado y PostgreSQL aislado, incluida concurrencia real y SQL directo.
- **REQ-09A, integrado y verificado:** cola persistente, reintentos con la misma operación, expiración y recuperación; reserva virtual real confirmada con un único evento Google cuyo enlace coincide con el acceso virtual. La cita sintética se conserva en el volumen local.
- **REQ-14, integrado:** 108 pruebas de agenda, incluido PostgreSQL aislado con migraciones 004–007, instalación nueva equivalente, fallos de migración y concurrencia. Smoke test, build y lint también pasan; la reserva virtual real se verificó aparte.

## Criterios de aceptación de la primera etapa

1. Identidades persistentes válidas y vínculos inequívocos permiten solo las operaciones propias; identidades inválidas, ajenas o no vinculadas son rechazadas.
2. Un paciente autorizado puede consultar franjas concretas, incluidas las generadas por repetición, calculadas con citas y zonas horarias y con las excepciones según la política que se acuerde; un día sin franjas está bloqueado. Los casos de cambio de horario se comportan según la política acordada.
3. Una cita válida se guarda y puede consultarse por las partes autorizadas; solicitudes inválidas o fuera de disponibilidad no se guardan.
4. Las pruebas concurrentes demuestran que no se crean citas solapadas para los recursos y estados acordados.
5. Las migraciones se prueban en bases aisladas y el arranque y las verificaciones del proyecto están documentados y pasan, o se reporta explícitamente cualquier bloqueo.

## Segunda etapa — integración operativa del frontend (etapa 2A implementada; validación visual pendiente)

**Objetivo prioritario:** permitir desde las pantallas existentes operar lo ya implementado en la etapa 1: registrar y consultar franjas propias; configurar su modalidad/consultorio; consultar horarios libres; reservar y consultar citas propias; y acceder a una conferencia virtual confirmada. Esto **no equivale** a habilitar cancelación, reagendamiento, aprobación de citas o notificaciones. La integración está desarrollada, pendiente de validación manual en navegador con identidades persistentes.

### Punto de partida histórico, antes de implementar 2A (07-11-2026)

- `frontend/src/App.jsx` mantiene JWT y perfil en memoria y enruta según rol; `frontend/src/services/api.js` consume solo `VITE_API_URL` (API principal, puerto 8000). El servicio de agenda es independiente (puerto 8001), sin CORS configurado actualmente; `frontend/vite.config.js` no define proxy.
- `modules/paciente/pages/Dashboard.jsx` inicializa citas ficticias y muestra una próxima cita fija; `modules/paciente/agenda/PatientAgenda.jsx`, `TimePicker.jsx` y `agendaModel.js` crean/modifican/cancelan citas solo en memoria. El selector ofrece cualquier minuto entre 09:00 y 19:00, duración fija de 50 minutos y exclusión local de fines de semana, restricciones que **no representan** el contrato real.
- `modules/profesional/pages/ProfessionalDashboard.jsx` inicializa citas/franjas ficticias; `modules/profesional/agenda/ProfessionalAgenda.jsx` añade y quita bloques semanales localmente y ofrece confirmar, rechazar o reactivar solicitudes solo en memoria. La API nueva no permite esas operaciones ni elimina franjas.
- La selección de especialistas en `agendaModel.js` usa dos nombres e IDs ilustrativos (`nutricion`, `psicologia`), no los `id_especialista` enteros de la base. `GET /admin/especialistas` existe en la API principal pero es **solo para administración**, no es un catálogo para pacientes. El listado de citas de agenda devuelve IDs, no nombres de especialistas ni de pacientes.
- `modules/paciente/programas/MisCohoras.jsx` enlaza «Agendar con ella» a Mis citas; el enlace visual puede conservarse, pero no debe prometer asignación a una especialista ficticia ni disponibilidad de cohorte no comprobada.

### Requisitos de esta integración

**E2-F01 — Alcance visual y convivencia.** Mantener la estructura, componentes, estilos, navegación y accesibilidad actuales de acceso y dashboards. Cambiar solo los controles y textos necesarios para operar la agenda real; coordinar antes de editar archivos del frontend que otra persona esté modificando. No alterar módulos clínicos, comunidad, cursos ni perfil, salvo referencias a citas de ejemplo que se vuelvan engañosas. Al entrar a agenda, nunca mezclar datos ficticios con citas o franjas reales; conservar la demo de otros módulos claramente marcada como ilustrativa.

**E2-F02 — Conexión, identidad y permisos.** Reutilizar el JWT en memoria emitido por `/login` y comprobado por `/perfil`; enviarlo como Bearer al servicio independiente. Usar `VITE_AGENDA_URL` separado de `VITE_API_URL` y configurar CORS en `schedule_service` restringido al origen local configurado y a los métodos/cabeceras necesarios; implementado y probado por HTTP, falta validar en navegador con ambas APIs levantadas. No almacenar token en localStorage, URL ni archivos; no asumir que el modo demo sirve para agenda. Usar una clave JWT estable compartida, bases migradas y vínculos explícitos; ausencia de vínculo muestra un bloqueo accionable sin crearlo en el navegador. Identidad y propiedad siguen validándose en servidor.

**E2-F03 — Especialistas disponibles y nombres autorizados.** El equipo inicial previsto es de **una nutrióloga y una psicóloga**; no fijar ese número ni sus IDs/nombres en código o contrato: si se incorporan otras profesionales activas, podrán aparecer sin rediseñar el flujo. El paciente podrá elegir entre **todas las especialistas activas**; no restringir por supuesta asignación a su equipo mientras tal relación no exista en el backend. El endpoint de lectura para pacientes vinculados entrega `id_especialista` real, nombre y especialidad, sin exponer `/admin/especialistas` ni datos privados. «Agendar con ella» abre la selección general de Mis citas sin inventar una asignación. El nombre de la especialista en citas se resuelve desde el catálogo. En la agenda profesional se muestra **el nombre del paciente de sus propias citas**: la consulta protegida proyecta el nombre desde el vínculo existente, sin datos clínicos ni nombres de pacientes ajenos. Catálogo y proyección se probaron con HTTP simulado y PostgreSQL aislado; falta validar la pantalla en navegador. No equiparar `id_usuario` con `id_especialista` ni con `id_paciente`.

**E2-F04 — Disponibilidad profesional.** En `ProfessionalAgenda.jsx`, usar `GET /api/agenda/franjas` para el rango visible y `POST /api/agenda/franjas` con `tipo: fecha` o `repeticion`, zona IANA, horas, `duracion_minutos`, modalidades y datos de consultorio cuando proceda; `PUT /api/agenda/franjas/{id_franja}` solo cambia modalidades/consultorio de una franja sin citas vigentes. Añadir selección de fecha o período y días de repetición dentro del formulario existente, en lugar de guardar un «Lunes» perpetuo. Mostrar guardadas/rechazadas y motivo por fecha en respuestas 200 parciales; una fecha sin franjas no es disponible. No mostrar «Quitar», confirmar/rechazar/reactivar citas ni editar horarios de franjas como acciones operativas mientras falten endpoints; diferenciar expresamente las restricciones del modelo anterior y excepciones.

**E2-F05 — Horarios y reserva del paciente.** Sustituir la generación local por `GET /api/agenda/horarios` de la especialista real, fecha/rango y zona IANA explícita. Presentar únicamente bloques exactos devueltos, con duración y modalidades de cada bloque; no imponer 50 minutos, rango 09–19 ni prohibición general de fines de semana. Para reservar usar `POST /api/agenda/citas` con `id_especialista`, `inicio_utc` exacto devuelto, modalidad habilitada y zona IANA; nunca enviar `id_paciente` ni escribir una cita ficticia antes del 201. Si otro usuario toma el bloque (409), volver a consultar y permitir elegir otro sin duplicar la reserva. Presencial muestra dirección/ubicación devueltas; virtual muestra `preparando` hasta que el worker confirme, sin enlace inventado.

**E2-F06 — Consulta y acceso virtual.** Cargar `GET /api/agenda/citas?zona_horaria=...&limite=100` y detalle propio para calendario/lista y vista profesional. Se mostrarán las citas devueltas, incluidas las anteriores, como **registro de agenda, no historial clínico ni prueba de atención efectiva**. La API devuelve hasta las 100 más recientes, sin paginación ni contador total: indicar «Se muestran hasta 100 citas más recientes; puede haber citas anteriores» sin afirmar que existen otras ni que el historial está completo. Paginación y relación con futuros expedientes quedan diferidas hasta que se necesiten y se defina ese servicio; no confundir expediente con registro de programación. Respetar estados reales (`preparando`, `pendiente`, `confirmada`, `cancelada`, `completada`) sin atribuirles asistencia clínica, y fechas de instantes UTC convertidas a la zona indicada. Para pacientes, usar `GET /api/agenda/acceso-virtual` y, tras elección explícita de una cita, `GET /api/agenda/citas/{id_cita}/conferencia` al pulsar «Unirse». No guardar ni mostrar enlaces en listas; 409 indica que aún no está disponible o ya finalizó. Refrescar el estado al volver a la vista o mediante comprobación acotada mientras `preparando`; no iniciar Google desde el navegador ni crear eventos reales durante pruebas sin autorización.

**E2-F07 — Estados, errores y seguridad de la interfaz.** Mostrar carga, lista vacía, error y confirmación por separado, sin presentar la caída de API/worker como «no hay horarios». Tratar 401 (sesión), 403 (rol), 404 (recurso ajeno/no disponible), 409 (vínculo, carrera o Meet pendiente), 422 (contrato/zona/límites) y 503 (configuración o base), sin activar fallback demo ni repetir POST de reserva automáticamente tras timeout incierto. Manejar respuesta 200 parcial en franjas sin atribuir guardado a las rechazadas. Preservar foco/teclado y mensajes accesibles de los diálogos.

**E2-F08 — Operación y aceptación.** Documentar arranque conjunto de API principal, agenda, PostgreSQL y worker; `backend/.env` y `backend/schedule_service/.env` privados, misma clave estable, `frontend/.env` local y migraciones existentes previamente aplicadas con respaldo. Probar con identidades persistentes sintéticas y datos aislados, sin limpiar el volumen de trabajo ni crear más eventos reales de Google sin permiso. Los indicadores de portada y panel profesional solo serán «reales» si derivan de la API; en otro caso deben conservar su etiqueta de ejemplo o quedar fuera del flujo de citas.

### Criterios de aceptación (verificación de navegador pendiente)

1. Una especialista persistente registra una fecha y una repetición; consulta lo guardado y configura modalidades/consultorio cuando no hay citas. Un resultado parcialmente rechazado se comunica por fecha; un cambio con citas vigentes no altera los datos.
2. Un paciente persistente y vinculado puede elegir cualquiera de las especialistas activas (inicialmente una nutrióloga y una psicóloga, sin límite fijo), ve bloques reales, reserva un bloque disponible presencial o virtual, y lo consulta en Mis citas. Un bloque ya tomado desaparece o da 409 y la pantalla se actualiza sin cita local falsa.
3. Presencial queda confirmada con dirección real; virtual queda preparando y solo ofrece «Unirse» después de que el worker confirme y la API revalide una cita propia y vigente. Sin worker no se promete enlace ni se confirma automáticamente.
4. Paciente y especialista ven únicamente sus citas; cada especialista ve el nombre de los pacientes solo en sus propias citas, sin información clínica. El acceso ajeno, el rol incorrecto, la falta de vínculo y las fallas de base se explican sin exponer datos. El dashboard no presenta citas sintéticas como reales.
5. No hay botones operativos de cancelación, reagenda, confirmación/rechazo profesional ni eliminación de franjas sin API; la navegación, el login y las partes del diseño ajenas a agenda permanecen funcionales.
6. La consulta muestra hasta 100 citas más recientes (también anteriores) con aviso de límite, sin prometer historial completo, paginación ni expediente; si hay más profesionales activas, el selector no requiere cambios de código para mostrarlas.
7. Pasan build, lint, smoke test, pruebas aisladas de agenda y revisión manual de navegador (login válido/inválido, perfil protegido, logout, navegación y flujos de agenda), sin tocar eventos externos reales por defecto.

### Decisiones y verificaciones pendientes

- Validar en navegador las proyecciones ya implementadas: catálogo de especialistas activas para pacientes vinculados y nombre de paciente solo en citas propias de especialista. No reutilizar `/admin/especialistas` ni inventar permisos clínicos.
- Verificar CORS local restringido en navegador y coordinar antes de editar archivos que la persona responsable del diseño modifique en paralelo.
- Mantener pendiente la presentación de citas sin `id_franja` del modelo anterior. El límite visible de 100 y el aplazamiento de la paginación están acordados; reevaluarlos solo cuando exista una necesidad real o se defina el servicio de expedientes.
- Establecer una política para excepciones anteriores antes de convertirlas en controles de reserva o permitir edición/eliminación; por ahora se preservan sin mezclarlas con franjas nuevas.

## Segunda etapa — flujos de cancelación y reagendamiento todavía sin especificar

Incluir cancelación y solicitudes de reagendamiento de citas **solo después** de acordar permisos, aceptación/rechazo, transiciones de estado, liberación de horarios y pruebas. La integración frontend anterior no depende de fingir que esas funciones ya existen ni las incluye por defecto; su prioridad y alcance deben confirmarse antes de desarrollarlas.

**Reglas de plazo acordadas para solicitar reagenda:** la especialista puede solicitarla con al menos 3 horas de anticipación al inicio de la cita y el paciente con al menos 6 horas, en ambos casos incluyendo el límite exacto. Por ejemplo, para una cita a las 13:00, los límites son las 10:00 y las 7:00 respectivamente. Comparar instantes reales con zona horaria, no horas de pared de usuarios distintos. Queda por definir qué ocurre fuera del plazo y cómo se acepta o rechaza una solicitud.

Cuando una modificación de franja afecte varias citas, se aplica la regla REQ-11A a cada una. Todas deben aceptar y quedar reagendadas para aplicar la modificación; un rechazo descarta la modificación, sin revertir automáticamente citas ya reagendadas. La regla de qué ocurre fuera del plazo para una solicitud independiente del paciente sigue pendiente.
