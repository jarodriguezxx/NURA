# Requisitos: fechas de actividades en Inicio y Actividades

## Producto final

La profesional crea y publica cursos, talleres, eventos y conferencias con fechas reales
de demostración mediante el flujo existente de la API (`POST/PATCH /api/v1/workshops`).
La paciente `demo@nura.com` ve esas fechas en dos lugares:

1. **Inicio**: las actividades en las que está inscrita muestran fecha de inicio y cierre
   (y, cuando existan, las sesiones de su calendario). El calendario de Inicio marca
   también las fechas publicadas de las actividades, incluso si aún no está inscrita.
2. **Actividades → Mis actividades**: cada actividad inscrita muestra su fecha de inicio
   y cierre junto al tipo y al estado. Disponibles conserva su regla actual.

Los datos se guardan en PostgreSQL local (`auth_db`) a través de la API, no en memoria
ni en un fixture. Se siembra una actividad de cada tipo con fechas futuras cercanas y se
confirma la inscripción de la cuenta demo en al menos una de ellas para recorrer el flujo
completo profesional → publicación → solicitud → aceptación → visualización de la paciente.

## Fuera de alcance

- No se modifica el módulo **Agenda y Citas** ni `backend/schedule_service`.
- No se crean citas, reservas, recordatorios ni eventos de Google.
- No se añaden permisos, estados nuevos ni funcionalidades clínicas.
- No se cambia el diseño del login ni el dashboard existente más allá de lo aquí descrito.

## Criterios de aceptación

- Las cuatro actividades sembradas existen en `GET /api/v1/workshops` con su tipo,
  estado `Publicado`, fechas de inicio/cierre y número de sesiones coherente.
- La inscripción aceptada de la cuenta demo es real (fila en `taller_inscripcion`).
- El Inicio de la paciente muestra inicio/cierre de sus actividades inscritas.
- El calendario de Inicio pinta las fechas de las actividades publicadas; las inscritas
  se distinguen de las demás y el texto accesible indica de qué actividad se trata.
- Mis actividades muestra inicio/cierre sin romper búsqueda, filtros ni historial.
- `lint`, `build`, `smoke_test.py` y las pruebas de calendario/actividades siguen pasando,
  salvo los fallos de fecha previamente documentados.
- No se guardan tokens, secretos ni datos personales en memorias, documentos ni Git.

## Decisiones

- Las fechas de las publicadas se muestran como referencia de agenda, no como citas
  confirmadas ni como asistencia.
- El sembrador es idempotente: si ya existe una actividad con el mismo nombre, la
  reutiliza y no duplica inscripciones.
- Las fechas se formatean en el navegador con la misma zona y estilo del calendario actual.
- Las modalidades única/en línea/presencial no envían `calendario` JSON: la API solo lo
  admite en actividades mixtas, así que el sembrador usa `fecha_inicio`/`fecha_fin` y
  `numero_sesiones` (decisión tomada tras recibir un 422 de validación).

# Requisitos (segunda entrega): calendarios unificados, color de confirmadas y apertura de fichas

## Producto final

1. **Mismo formato de calendario.** Las vistas «Citas» (paciente y profesional) y
   «Mi disponibilidad» usan la rejilla y la leyenda del calendario del Inicio: celdas
   redondeadas sin borde de tabla, número en círculo, hasta cuatro barras por día con
   `+n`, selección lila y detalle al lado. Conservan sus pestañas, filtros, selector de
   especialista, acciones y textos de ayuda.
2. **Color de confirmadas.** En los calendarios de la profesional, una cita
   agendada/confirmada se pinta lila suave (`#D8B9EE`); una cita por aceptar se pinta
   lila oscuro (`#8E6BC2`) para que se distingan. El verde de Nutrición del calendario
   de la paciente no cambia.
3. **Sesiones reales sembradas.** Las actividades de demostración 14 y 15 se ajustan por
   API (`PATCH /api/v1/workshops/{id}`) a modalidad mixta con un `calendario` de fechas
   reales, de modo que `GET /api/v1/actividades/calendario` devuelva sus sesiones y el
   Inicio de `demo@nura.com` las muestre con hora y modalidad.
4. **Apertura de fichas.** Las fichas de tipo `Actividad`, `Autoevaluación` y `Chat`
   (foro del curso) registran cuándo pasan a `Activa` en un campo `activada_en` y se
   muestran en el calendario del Inicio de la paciente en esa fecha, con el título y el
   tipo de ficha. Al deshabilitar una ficha deja de mostrarse. No son citas ni sesiones
   con enlace de Meet.

## Fuera de alcance

- No se modifica `backend/schedule_service` ni se crean citas, reservas o eventos.
- No se cambia el login, el diseño general del dashboard ni los permisos existentes.
- No se publica nada en producción; la migración es local y debe aplicarse de forma
  explícita en cualquier otra instalación, previo respaldo.
- No se añade una fecha programada por la profesional: el día es el de la transición a
  `Activa`, elegido así por el usuario.

## Criterios de aceptación

- Las rejillas de Citas y Mi disponibilidad usan el mismo componente compartido que el
  Inicio; las pruebas de navegación de meses, selección de día y detalle siguen pasando.
- Ninguna aserción de leyenda o `aria-label` de calendarios existentes se rompe.
- Las citas confirmadas de la profesional usan el lila suave en barras, puntos y leyenda;
  las por aceptar conservan un tono distinguible.
- El sembrador actualizado aplica el `PATCH` de forma idempotente y la API devuelve
  sesiones de los ids 14 y 15 para `demo@nura.com` en el rango del mes.
- La migración añade `taller_actividad.activada_en`; al activar una ficha se registra la
  fecha y al deshabilitarla se conserva el valor histórico pero no se renderiza.
- `GET /api/v1/actividades/calendario` devuelve una lista `fichas` con fecha, título y
  tipo para las fichas activas visibles, y el Inicio las pinta con su propia categoría.
- `lint`, `build`, `smoke_test.py`, pruebas unitarias/de navegador y los smoke de
  talleres/actividades siguen pasando sobre bases temporales.

## Decisiones

- Se reutiliza `CalendarioSeccion.jsx` extrayendo su rejilla y leyenda a un componente
  compartido, en vez de duplicar el estilo en CSS de agenda.
- La apertura es un dato nuevo (`activada_en`), no `creada_en`: esta última es auditoría
  y no coincide necesariamente con el día en que la ficha se volvió visible.
- Las fichas se entregan en una clave `fichas` separada de `sesiones` para no mezclar
  encuentros del curso con contenido que se abre, y para evitar colisiones de claves
  cuando varias fichas comparten fecha.

# Requisitos (tercera entrega): fichas entregadas fuera del calendario

## Producto final

Cuando una paciente envía su evidencia en una ficha de tipo `Actividad` o
`Autoevaluación`, esa ficha deja de mostrarse en **su** calendario del Inicio. Si
borra todos sus envíos de esa ficha, vuelve a aparecer en la fecha de apertura. El
cambio es solo para esa paciente: no altera el estado de la ficha, lo que ve la
profesional ni lo que ven otras participantes. `Chat` y los demás tipos siguen igual.

## Fuera de alcance

- No se modifica `taller_evidencia`, la subida a Drive ni los permisos existentes.
- No se añade un campo de «completada», una fecha nueva ni un estado de ficha.
- No se oculta la ficha en **Mis actividades**: sigue visible con sus envíos y la
  opción de enviar otra evidencia.

## Criterios de aceptación

- `GET /api/v1/actividades/calendario` omite en `fichas`, para la paciente
  autenticada, las fichas `Actividad`/`Autoevaluación` con al menos una evidencia
  suya; mantiene las demás fichas y la clave `fichas` separada de `sesiones`.
- Las mismas fichas reaparecen al borrar el último envío de esa paciente.
- La profesional y las demás pacientes siguen viéndolas; `activada_en` no cambia.
- No hay migración nueva; las pruebas de talleres, el build y el navegador siguen
  pasando, y no se guardan secretos ni datos personales en la documentación.

## Decisiones

- Se consulta la evidencia real en lugar de guardar un estado derivado: el calendario
  refleja lo que ocurrió y se corrige automáticamente al borrar el último envío.
- La regla vive en el endpoint, no en la interfaz, para que valga también al recargar
  o al consultar el calendario desde otra vista.

# Requisitos (cuarta entrega): calendarios vigentes, navegables y sin psicología

## Producto final

- Ningún calendario (Inicio y Agenda de la paciente, Inicio y Agenda de la profesional)
  pinta citas de psicología ni muestra esa leyenda. El color púrpura queda reservado a
  las fichas abiertas en los calendarios de la paciente; el lila de la profesional
  sigue identificando sus citas por aceptar y agendadas. No se borra ninguna cita ni
  se cambia la agenda clínica: solo se oculta esta especialidad en las rejillas.
- Las sesiones y fichas del calendario de actividades solo aparecen mientras la
  actividad está `Publicada`. Las actividades `Cerradas` que viven en el historial dejan
  de generar marcadores, tanto para la paciente como para la profesional. En el Inicio
  de la paciente, las fechas de inicio/cierre solo se marcan si está inscrita.
- En el Inicio de la paciente, cada marcador del panel lateral abre su destino:
  una ficha abre su curso en «Mis actividades» y resalta esa ficha; una sesión o una
  fecha de actividad abre el detalle del curso; una cita abre su detalle en «Agenda»;
  un pendiente abre la acción correspondiente en «Agenda» o en el Diario.
- Los botones de actividades disponibles y vigentes dejan de decir «Ver actividad» o
  «Abrir actividad»: usan «Abrir curso», «Abrir taller», «Abrir evento» o «Abrir
  conferencia» según `tipo_programa`, con «Más información» como respaldo.

## Fuera de alcance

- No se modifica la base de citas, los permisos, las inscripciones ni los estados de
  actividades/fichas. No hay migración nueva.
- No se cambia la vista «Historial», que sigue consultable desde «Mis actividades».
- No se cambia el color verde de Nutrición ni el lila de las citas de la profesional.
- No se ocultan las fichas entregadas de la entrega anterior: esa regla sigue vigente.

## Criterios de aceptación

- Las rejillas del Inicio y de Citas no contienen marcadores de citas de psicología y
  sus leyendas no mencionan esa especialidad.
- `GET /api/v1/actividades/calendario` no entrega sesiones ni fichas de talleres
  `Cerrados`, y cada ficha incluye `id_taller` para poder abrir su curso.
- `activityDateEvents` ignora actividades no inscritas, y `workshopRequests` ignora
  talleres cerrados.
- Al hacer clic en una ficha del Inicio se abre `?seccion=Actividades&vista=Mis
  actividades&actividad=<id>&ficha=<id>` y esa ficha queda enfocada; las sesiones,
  fechas y citas abren sus destinos sin perder la navegación por pestañas.
- Los textos por tipo aparecen tanto en Disponibles como en Vigentes, con «Más
  información» para tipos no reconocidos.
- Pasan lint, build, pruebas Node/backend y comprobación en navegador; sin secretos ni
  datos personales en la documentación.

## Decisiones

- La ocultación de psicología se hace al construir cada calendario, no borrando filas:
  el historial clínico permanece intacto y se puede reactivar cambiando solo la vista.
- La regla de vigencia se aplica en la API de calendario y en los modelos del Inicio,
  para que no dependa de qué pantalla consulte los datos.
- La navegación usa los parámetros de URL ya existentes (`seccion`, `vista`,
  `actividad`) y añade `ficha` solo cuando el destino es una ficha concreta.

# Requisitos (quinta entrega): solo vigentes en «Mis actividades»

## Producto final

En «Actividades → Mis actividades → Vigentes» solo aparecen las inscripciones que
están pasando ahora: se ocultan las que tienen estado `Cerrado` y las que ya pasaron
su `fecha_fin`, calculada en la zona de la agenda. «Historial» sigue igual y conserva
las actividades cerradas; no se borra ni se cambia ninguna inscripción.

## Fuera de alcance

- No se toca el catálogo «Disponibles» ni las fechas que pinta el calendario del Inicio.
- No se modifica la API, la base de datos, los permisos ni los estados de las actividades.
- No se elimina la pestaña «Historial».

## Criterios de aceptación

- Una inscripción `Cerrada` no aparece en «Vigentes» y sigue en «Historial».
- Una inscripción publicada cuyo `fecha_fin` ya pasó no aparece en «Vigentes».
- Una inscripción con `fecha_fin` en el futuro, hoy o sin fecha válida aparece en «Vigentes».
- El filtro de tipo solo ofrece tipos presentes en la lista que se está mostrando.
- Pasan lint, build, las pruebas Node y la comprobación del flujo en navegador.

## Decisiones

- La fecha de hoy se toma en `America/Mazatlan`, la misma zona que usa la agenda,
  para no ocultar una actividad por diferencia de zona horaria del dispositivo.
- La regla es de presentación, en la vista «Mis actividades»: no se añade un estado
  derivado ni se escribe en la base de datos.

# Requisitos (sexta entrega): Inicio limpio y fechas obligatorias al crear

## Producto final

- El panel «Tus actividades» del Inicio solo lista inscripciones en curso: aplica la
  misma regla de «terminada» que «Mis actividades → Vigentes» (estado `Cerrado` o
  `fecha_fin` pasada). Ya no se muestra la etiqueta «Terminada» ni una actividad sin
  fechas que debería estar cerrada.
- El icono del tipo de actividad queda separado del texto por un espacio real en
  cada tarjeta del panel.
- El formulario de creación/edición de cursos, talleres, eventos y conferencias
  exige fecha de inicio en todos los casos, fecha de cierre en Curso/Taller y una
  fecha por sesión en modalidad mixta (sin repetir fechas y con ambas modalidades).
  No se permite guardar con fechas vacías aunque el estado sea `Borrador` o sea gratuita.
- Las fechas de inicio/cierre del Inicio tampoco se marcan para inscripciones
  terminadas, para que el calendario y la lista digan lo mismo.

## Fuera de alcance

- No se borran ni se editan actividades antiguas ni se corrigen datos reales.
- No se cambia la API, la base de datos, los permisos ni los estados de las fichas.
- No se altera «Historial» ni el catálogo «Disponibles».

## Criterios de aceptación

- Una actividad cerrada o con `fecha_fin` pasada no aparece en «Tus actividades» ni
  genera marcadores de fecha en el calendario del Inicio.
- El chip de tipo del panel conserva su texto y tiene separación visible entre icono y texto.
- El formulario bloquea el envío sin fecha de inicio, sin cierre en Curso/Taller y
  con sesiones incompletas o duplicadas en mixtas; muestra un mensaje concreto.
- Pasan lint, build, pruebas Node y la comprobación del Inicio en navegador.

## Decisiones

- Se reutiliza `actividadTerminada` en lugar de duplicar la condición: la lista, el
  filtro de «Vigentes» y los marcadores del Inicio comparten una sola definición.
- La validación vive en `validacionPrograma.js`, junto al formulario, y se apoya en
  atributos `required` del navegador; no se añade una restricción nueva a la API.

# Requisitos (séptima entrega): sesiones en todo el formulario y paridad del calendario profesional

## Producto final

- El formulario de crear/editar curso, taller, evento o conferencia muestra siempre el
  subformulario «Fechas y sesiones», también en modalidad en línea o presencial. Cada
  sesión define fecha, modalidad, hora y acceso; las sesiones en línea reciben un enlace
  de demostración de Meet (`https://meet.google.com/xxx-xxxx-xxx`) generado al asignar la
  modalidad, que se puede editar. No hay integración real con Google Meet.
- Las sesiones son la fuente de `fecha_inicio`, `fecha_fin` y `numero_sesiones` en
  cualquier modalidad; la API las acepta también en actividades no mixtas y valida fechas
  únicas y modalidad coherente.
- El calendario del Inicio de la nutrióloga ofrece las mismas funciones que el de la
  paciente: clic en sesión y en fecha de actividad abre el detalle de la actividad, clic
  en cita abre su detalle en Agenda, leyenda de «Fecha de actividad» y acción «Ver en
  Actividades». Las actividades propias se marcan en inicio y cierre aunque sean
  borradores; se omiten las cerradas o terminadas, igual que en la paciente.

## Fuera de alcance

- No se crean reuniones reales ni se llama a Google: el enlace es una URL de demostración.
- No se toca `backend/schedule_service`, los permisos ni las funcionalidades clínicas.
- No se cambia el verde de Nutrición ni el color de las citas de la profesional.
- No se borran actividades, sesiones ni citas existentes.

## Criterios de aceptación

- El subformulario aparece al crear y al editar en las cuatro modalidades; no hay campos
  duplicados de fecha única, hora, sede o enlace fuera de las sesiones.
- La validación exige al menos una sesión con fecha válida, sin fechas repetidas; en
  mixta exige una sesión en línea y otra presencial; en simple exige la modalidad de la
  actividad.
- Al pasar una sesión a `En línea` se rellena un enlace Meet demo editable y distinto.
- `POST/PATCH /api/v1/workshops` guarda `calendario` en modalidad simple y deriva las
  fechas de las sesiones; el detalle y el calendario de actividades devuelven el enlace.
- En el Inicio profesional, sesión/fecha/cita abren su destino y la leyenda distingue las
  fechas de actividad; las cerradas y terminadas no generan marcadores.
- Pasan lint, build, pruebas Node (incluidas validación y enlace demo), navegador de
  Inicio y profesional, `smoke_test.py`, `taller_smoke_test.py` y `actividades_smoke_test.py`.

## Decisiones

- Se eligió «Mostrarlo siempre» para que no haya dos formas distintas de introducir
  fechas: las sesiones sustituyen a los campos sueltos de fecha/hora/acceso.
- El enlace es de demostración, generado en el navegador; se eligió «Link demo
  automático» sin networking ni credenciales de Google.
- Para los clics profesionales se eligió «Clics y «Abrir sesión»»: se reutilizan los
  destinos ya existentes (detalle de actividad y detalle de cita) en vez de crear vistas.
- La vigencia de las actividades propias usa la misma regla que la paciente, con
  estados `Borrador`/`Publicado` y sin exigir inscripción.
- En los pendientes del Inicio de la paciente se conserva clicable solo el título; se
  quita el botón inferior («Registrar un momento» / «Ver en Agenda») que repetía el
  mismo destino. El botón general «Ver en Agenda» del pie del calendario se mantiene.
- En el Inicio de la nutrióloga, las palabras «curso/cursos» se sustituyen por
  «actividad/actividades» en la tarjeta de administración, la nota de PostgreSQL y la
  descripción del calendario; no cambian los nombres de tipos (Curso, Taller, Evento,
  Conferencia) ni las pantallas de Actividades.

# Requisitos (octava entrega): confirmación automática del pago en actividades

## Producto final

En cada curso, taller, evento o conferencia de pago, la profesional puede activar
**«Confirmar el pago automáticamente al recibir el comprobante»**. Con el interruptor
activo, al subir la paciente su comprobante de transferencia la inscripción pasa sola a
`Aceptada`, sin que la profesional tenga que pulsar «Confirmar pago». La profesional
sigue viendo ese comprobante en **Pagos** y puede pedir otro (la paciente vuelve a quedar
pendiente y puede resubir) o dar de baja a la participante. Con el interruptor apagado el
flujo manual actual no cambia.

El Inicio de la nutrióloga muestra un pendiente «comprobante de pago por revisar» que
abre **Actividades**, tanto para los comprobantes automáticos como para los manuales.

## Fuera de alcance

- No se integra Stripe, Mercado Pago, PayPal, webhooks ni verificación bancaria: no se
  comprueba que el dinero llegó, solo que se subió un archivo con formato válido.
- No se añaden reembolsos, notificaciones nuevas, permisos ni funcionalidades clínicas.
- No se modifica `backend/schedule_service` (pagos de citas) ni el flujo de actividades
  gratuitas. No se cambia el diseño del acceso ni del dashboard.
- No se publica en producción: la migración se aplica de forma explícita y previo
  respaldo en cada instalación.

## Criterios de aceptación

- La columna `taller.confirmacion_automatica` nace con valor `false` en actividades
  nuevas y existentes; una actividad gratuita siempre la guarda como `false`.
- El formulario de crear/editar actividad ofrece la casilla solo cuando el costo es
  «De pago», y el detalle explica la regla vigente en «Solicitudes».
- Con el interruptor activo: aprobar la solicitud reserva el lugar; subir el comprobante
  devuelve `Aceptada`, mantiene el comprobante en revisión y la paciente ve
  «Inscripción confirmada»; el Inicio profesional marca el pendiente y el detalle sigue
  mostrando el comprobante para revisión.
- «Pedir otro comprobante» devuelve la inscripción a pendiente, permite una nueva carga y
  vuelve a confirmar automáticamente; «Confirmar pago» sigue funcionando en ambos modos.
- Con el interruptor apagado, el flujo manual probado sigue intacto.
- Pasan lint, build, pruebas Node/de navegador y los tres smoke tests de backend.

## Decisiones

- El interruptor nace apagado para no cambiar el comportamiento de actividades ya
  creadas; la activación es una decisión explícita por actividad.
- La aceptación automática ocurre en el servidor, dentro de la misma transacción de la
  carga, y el cupo ya estaba reservado al aprobar la solicitud: no puede desbordarse.
- La revisión posterior no desaparece: se distingue por el estado del comprobante, no por
  la etiqueta de la inscripción, para que una persona ya inscrita pueda ser corregida.
- El riesgo aceptado es que una captura falsa pueda confirmar una inscripción; por eso se
  conservan «Pedir otro comprobante» y «Dar de baja».

# Novena entrega: aviso de solicitudes de acceso en el Inicio

## Producto final

Al entrar a su Inicio, la nutrióloga ve un aviso compacto dentro de la sección
«TUS ACTIVIDADES» cuando una paciente quiere ingresar a una actividad y aún no
hay respuesta. El aviso indica cuántas solicitudes esperan y ofrece «Revisar
solicitudes», que abre Actividades con el detalle de cada persona y sus botones
para aceptar o rechazar. El pendiente del calendario del Inicio sigue existiendo.
El contador se actualiza solo al volver a la pestaña, al recuperar el foco y cada
30 segundos mientras la sección Inicio esté visible.

## Alcance

- Solo cuenta solicitudes de ingreso pendientes: `estado='Pendiente'` y
  `reserva_pago_hasta IS NULL`, en actividades no cerradas. No cuenta reservas de
  pago ni comprobantes; esos ya tienen su pendiente «Pago por revisar».
- El destinatario es la profesional que administra la actividad, dentro de su
  Inicio. No hay correo, push, campana nueva ni mensajes hacia la paciente.
- Se reutiliza `solicitudes`, que `GET /api/v1/workshops` ya entrega. No se crean
  tablas, migraciones ni endpoints nuevos.

## Criterios de aceptación

- Con una solicitud pendiente en una actividad no cerrada, el Inicio muestra
  «1 paciente quiere ingresar a una actividad» y el botón «Revisar solicitudes».
- Con dos o más, el texto usa el plural; sin solicitudes, el aviso no aparece y
  las actividades cerradas no contribuyen al conteo.
- «Revisar solicitudes» cambia a la sección Actividades, igual que el pendiente
  del calendario.
- Al enfocar la ventana, hacer visible la pestaña o esperar 30 segundos en
  Inicio, el listado de actividades se vuelve a consultar y el aviso refleja el
  estado actual sin recargar la página.
- Pasan lint, build, pruebas Node y la prueba de navegador del Inicio
  profesional.

## Decisiones

- El aviso vive dentro de «TUS ACTIVIDADES» en lugar de una tarjeta nueva porque
  antes se retiraron los resúmenes del Inicio por solicitud del equipo.
- No se añade una tabla de notificaciones: el dato ya existe y solo faltaba
  que el Inicio lo consultara de nuevo. Esto evita correos y emisores nuevos.
- El aviso global no sustituye al pendiente con fecha del calendario: ambos
  usan el mismo conteo y llevan al mismo destino.

# Décima entrega: aviso de aprobación y pago para la paciente

## Corrección previa

Al aprobar una actividad de pago aparecía «No se pudo consultar la base de datos».
El error no era de conexión: `auth_db` no tenía la tabla
`public.cuenta_transferencia_especialista` creada por la migración 030. Se respaldó
la base, se aplicó esa migración y se verificó que «Aprobar y reservar» devuelve
`Pendiente de pago` con inicio y fin del plazo. No se cambió el código por ello.

## Producto final

En el Inicio de la paciente, dentro de «Tus actividades», aparece un aviso cuando
su solicitud a una actividad de pago fue aprobada y aún debe pagar. El aviso dice
que la solicitud fue aprobada y que tiene un lugar reservado, muestra el periodo
de pago configurado («Inicio de pagos» y «Fecha límite de pago», fechas de
Mazatlán) y la fecha exacta en que debe subir el comprobante. El botón «Subir
comprobante» abre directamente el formulario de esa actividad; mientras el
periodo no ha comenzado, el botón está deshabilitado y se indica cuándo se
habilita. El listado del Inicio se refresca al enfocar/visibilizar la pestaña y
cada 30 segundos, igual que el de la profesional.

## Alcance

- Solo avisa a la paciente de sus propias actividades con `solicitud` en
  `Pendiente de pago` o `Requiere otro comprobante`, excluyendo cerradas y
  terminadas. `Pago en revisión` no pide una nueva acción.
- Se reutilizan `GET /api/v1/workshops` y `GET /api/v1/actividades/{id}/pago`.
  El servidor sigue siendo quien decide `pago_abierto`; el navegador solo muestra
  y deshabilita, nunca habilita la subida anticipada.
- Supuesto: el aviso es interno, en el Inicio. No hay correo, push, campana,
  tabla de notificaciones ni mensaje nuevo hacia la profesional. Queda revisar
  si el equipo esperaba otro canal.

## Criterios de aceptación

- Con una solicitud aprobada en una actividad de pago, el Inicio muestra
  «Tu solicitud fue aprobada», el nombre de la actividad, el rango de fechas de
  pago y el plazo exacto para subir el comprobante.
- Con `Requiere otro comprobante`, el aviso indica que se necesita otro archivo
  y conserva el nuevo plazo devuelto por la API.
- Si `pago_abierto` es `false`, el botón «Subir comprobante» está deshabilitado
  y aparece la fecha en que se habilita; cuando el servidor lo habilita, el
  mismo botón abre el formulario sin recargar la página.
- «Subir comprobante» abre Actividades → Disponibles con esa actividad ya
  seleccionada y el formulario existente de pago.
- Pasan lint, build, pruebas Node del Inicio y de plazos, y la prueba de
  navegador del Inicio de la paciente.

## Decisiones

- El destino es Disponibles, no Mis actividades, porque el formulario de pago ya
  vive en el detalle del catálogo; no se duplica en otra vista.
- El plazo exacto se toma de `/pago` y no se calcula en el navegador: una edición
  posterior de las fechas de la actividad no debe alterar la reserva ya emitida.
- El aviso usa el estado derivado de la API; si la solicitud se confirma o
  vence, desaparece al refrescar. No se guarda historial de avisos leídos.

# Undécima entrega: resumen acotado en el Inicio de la paciente

## Producto final

«Tus actividades» del Inicio pasa a ser un avance: muestra como máximo cuatro
elementos en total, contando juntos los avisos de pago y las inscripciones
vigentes. Para llegar al listado completo se conserva un solo acceso, «Ver mis
actividades», en la esquina superior derecha. Las inscripciones siguen viéndose
todas en Actividades → Mis actividades → Vigentes; el Inicio solo deja de
saturar la pantalla.

## Alcance

- El corte se aplica al conjunto: los avisos de pago tienen prioridad por ser
  acciones pendientes y las inscripciones ocupan los lugares que queden.
- Se conservan los filtros existentes: cerradas y con `fecha_fin` pasada no
  cuentan para el resumen, igual que en «Actividades vigentes».
- Se retira el enlace inferior «Ver N actividades más en Mis actividades» por
  redundante; queda únicamente «Ver mis actividades» de siempre.
- No se cambia la API, el orden de la lista, los filtros de Mis actividades ni
  el calendario: el calendario sigue marcando todas las fechas publicadas.

## Criterios de aceptación

- Con dos avisos de pago y seis inscripciones vigentes, el Inicio muestra dos
  avisos y dos inscripciones: cuatro elementos en total.
- «Mis actividades → Vigentes» muestra las seis inscripciones sin corte.
- Solo aparece un botón «Ver mis actividades» en la sección; no hay enlace
  inferior de actividades restantes.
- Pasan lint, build, pruebas Node del Inicio y la prueba de navegador del Inicio
  de la paciente.

## Decisiones

- El límite es una constante (`LIMITE_RESUMEN_INICIO = 4`) en `inicioModel.js`
  y `resumenInicioPaciente()` reparte ese cupo entre pagos e inscripciones.
- Se conserva el enlace superior porque ya existía antes del resumen; el
  inferior se añadió en esta entrega y era duplicado.


## Pacientes por nutrióloga (7 dic 2026)
- Modo optativo PACIENTES_POR_NUTRIOLOGA=1, apagado por defecto. Asignación inicial por administrador, una responsable por paciente, sin transferencias automáticas.
- Filtrar en servidor pacientes, expediente, diario, notas, IA y asistente. Agenda: solicitudes nuevas solo a la profesional asignada.
- Migración 034 solo en bases locales aisladas; probar dos nutriólogas activas, sin asignación, acceso cruzado, roles incorrectos y modo legado. Publicación autorizada posteriormente: respaldo y migración 034 en Neon; 13 pacientes existentes con Ivonne y Verónica sin pacientes, según confirmación del propietario. No copiar cuentas de demo a producción.


## Modalidad elegida por la paciente (7 dic 2026)
- Sustituye la decisión anterior: paciente debe elegir presencial/en línea entre opciones disponibles y API exige ese valor. Nutrióloga ve la elección preseleccionada y puede ajustarla al aceptar; se conserva pago, permisos, consultorio y Meet. Solicitudes legadas por_definir requieren elección profesional. Sin migración ni cambios a citas existentes. Probar ambos sentidos, rechazo de omisión y pantallas móvil/escritorio antes de publicar.
