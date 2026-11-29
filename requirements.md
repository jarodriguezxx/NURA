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

