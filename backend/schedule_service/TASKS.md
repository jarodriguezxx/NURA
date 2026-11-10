# Tareas: microservicio de agenda y citas

Estado de referencia: 9 de noviembre de 2026. `[x]` indica trabajo realizado o decisión explícitamente acordada (según el texto de cada tarea); `[ ]` indica trabajo pendiente. El backend de la primera etapa y su verificación local constan en [REPORT.md](REPORT.md). La integración frontend de la etapa 2A está implementada y verificada en un entorno aislado; queda revisar el diff antes de commit.

## Etapa 1 — Backend de disponibilidad y reserva

### 1.1 Diagnóstico y entorno

- [x] Identificar el servicio independiente y los endpoints existentes.
- [x] Revisar el esquema de `schedule_db` y detectar que no evita por sí solo reservas solapadas.
- [x] Preparar el entorno local de Python y ejecutar las pruebas iniciales.
- [x] Respaldar `auth_db` y aplicar la migración 004 en el entorno local revisado; no asumir que esté aplicada en otros entornos.
- [x] Configurar localmente los servicios para verificar identidades persistentes sin publicar secretos.

### 1.2 Identidad y seguridad

- [x] Validar JWT persistente en agenda y comprobar el registro activo del especialista en `auth_db`.
- [x] Proteger la creación y consulta de disponibilidad y excepciones de cada especialista.
- [x] Resolver `id_usuario` a un único `id_paciente` existente; rechazar vínculos ausentes o duplicados sin crear registros automáticamente.
- [x] Probar identidad, roles, tokens inválidos, accesos ajenos y errores de base con datos sintéticos.
- [x] Definir y documentar el proceso explícito para crear el vínculo de paciente y resolver duplicados, incluida la prevención de duplicados concurrentes.
- [x] Integrar la identidad del paciente en la consulta de horarios; verificar vínculo y ocultar datos de citas ajenas.
- [x] Integrar la identidad del paciente en la creación/consulta de citas propias y probar el aislamiento entre usuarios.

### 1.3 Disponibilidad y excepciones

- [x] Registrar y consultar la disponibilidad propia del especialista.
- [x] Registrar y consultar días bloqueados y horarios especiales propios; rechazar excepciones duplicadas por fecha.
- [x] Probar validaciones, autorización y persistencia de excepciones en PostgreSQL aislado.
- [x] Acordar fechas concretas, varias franjas diarias y repetición por días de semana dentro de un período; sin franjas, el día no está disponible.
- [x] Documentar una propuesta de diseño de datos y las decisiones de migración y concurrencia aún abiertas en `REQUIREMENTS.md`.
- [x] Elegir franjas materializadas por fecha con referencia de grupo opcional; guardar fechas válidas de una repetición e informar los conflictos.
- [x] Generar candidatos por fecha y clasificar errores temporales individualmente en una utilidad aislada y probada; no persiste datos ni comprueba conflictos de base.
- [x] Implementar límites técnicos (366 días, 32 franjas de entrada, 1.000 candidatos), resultados parciales y pruebas PostgreSQL de concurrencia y preservación de franjas válidas.
- [x] Impedir mezcla por fecha con el modelo anterior desde ambas rutas de escritura, sin convertir registros ni asignarles una zona por suposición.
- [ ] Definir interacción de excepciones existentes con las franjas por fecha, tratamiento de solapamientos y protección de citas existentes.
- [ ] Mantener pendientes la edición y eliminación de excepciones hasta acordar su alcance y especificación.
- [x] Implementar y probar `POST/GET /api/agenda/franjas`: fechas individuales, varias franjas, repetición acotada, identidad, persistencia y conflictos parciales.
- [x] Implementar y probar `GET /api/agenda/horarios` para pacientes vinculados: bloques de nuevas franjas, sin conflictos de especialista o paciente y sin publicar fechas mezcladas con el modelo anterior.

### 1.4 Zonas horarias dinámicas

- [x] Acordar soporte para zonas horarias distintas por usuario, sin depender de la zona del servidor.
- [x] Acordar zona IANA explícita en cada solicitud de disponibilidad y rechazo por fecha de horas inexistentes o ambiguas, conservando las demás fechas válidas.
- [x] Implementar y probar validación de instantes locales y conversión a UTC; integrada en el registro de franjas.
- [x] Acordar e implementar en la utilidad aislada el rechazo de franjas que atraviesen cambios de horario; probar transiciones de una hora y de media hora.
- [x] Recibir zona IANA del paciente por parámetro de consulta; interpretar fechas en su calendario y devolver instantes UTC y horas locales explícitas.
- [x] Usar intervalos `[inicio, fin)` de un mismo día local y conectar validaciones a registro y repetición; permitir franjas adyacentes sin traslape.
- [x] Guardar fecha/hora local, zona IANA e instantes UTC por franja, con grupo para repetición.
- [x] Probar registro entre zonas distintas, conflictos por instante UTC y resultados parciales durante cambios de horario.

### 1.5 Reserva y consulta de citas

- [x] Acordar y probar ocupación para la consulta: pendiente/confirmada/completada bloquean, cancelada no; bloques desde el inicio de la franja, sin sobrantes ni inicios pasados, sin conflictos del paciente.
- [x] Acordar confirmación inmediata de reservas exitosas en la primera etapa y comando local explícito para vincular pacientes sin elegir ni borrar duplicados.
- [x] Acordar una o ambas modalidades por franja, elección del paciente solo entre habilitadas y ubicación/dirección obligatorias si incluye presencial; no inventar anticipación adicional.
- [x] Persistir modalidades y datos de consultorio; configurar franjas antiguas explícitamente, sin afectar citas ocupadas.
- [x] Diseñar las rutas de creación y consulta para pacientes y especialistas, con validación de identidad y propiedad.
- [x] Implementar persistencia de citas válidas usando horarios efectivamente disponibles.
- [x] Garantizar ausencia de traslapes bajo solicitudes concurrentes mediante mecanismos de persistencia adecuados.
- [x] Probar reservas válidas e inválidas, aislamiento de usuarios y concurrencia con PostgreSQL real y bases aisladas.

### 1.5.1 Google Meet — ampliación acordada de la etapa 1

- [x] Acordar cuenta organizadora de NURA, Meet único por cita y acceso autenticado estable de NURA por paciente; permitir cuentas personales para pruebas sintéticas.
- [x] Documentar preparación de Google Cloud y pruebas reales en `GOOGLE_MEET.md`; no confundir login Google con autorización Calendar.
- [x] Autorizar una cuenta de prueba real y verificar metadatos del calendario primario, permisos y capacidad anunciada de Meet; token fuera del repositorio con acceso privado.
- [x] Implementar consentimiento local, recarga/comprobación del token y pruebas controladas de permisos, errores y almacenamiento; no crea eventos.
- [x] Implementar cliente Calendar/Meet con UUID/ID estable, consulta ante duplicados, validación de evento/enlace y estados de conferencia lista/pendiente/fallida; probar errores controlados.
- [x] Crear un evento técnico real autorizado y verificar que repetir la operación conserva una sola prueba activa; informe privado fuera del repositorio. Evento conservado para prueba manual.
- [x] Prueba manual confirmada por el usuario: entrada y admisión de organizador/participante y un único evento en Calendar después de terminar la reunión.
- [ ] Retirar el evento técnico cuando el usuario lo autorice; permanece conservado.
- [x] Acordar preparación virtual hasta diez minutos con horario retenido, sin confirmación ni enlace ficticio, reintentos con el mismo ID y liberación al expirar sin éxito.
- [x] Acordar acceso estable: citas virtuales propias confirmadas no finalizadas, actuales/próximas, lista vacía sin citas y elección explícita del paciente; solo API.
- [x] Implementar cola persistente, leases acotados, expiración y recuperación/limpieza de eventos inciertos, sin llamadas de red dentro de transacciones largas.
- [x] Integrar conferencias con reservas persistentes y acceso estable autenticado.
- [x] Ejecutar la verificación real de una reserva virtual con Google y cuentas autorizadas: reserva creada, worker confirmó, evento único y enlace coincidente con el acceso virtual.

### 1.6 Migraciones y cierre

- [x] Crear y probar migración aditiva 005 de franjas y su inicialización equivalente 08, preservando tablas anteriores; aplicada al volumen local con respaldo.
- [x] Crear y probar las migraciones adicionales 006 (unicidad de vínculo) y 007 (reservas, preparación virtual y exclusiones), con sus equivalentes 09 y 10 en `docker-init`; probadas en bases aisladas y aplicadas al volumen local con respaldo.
- [x] Ejecutar el conjunto completo de pruebas de agenda, incluidos errores, zonas horarias y condiciones de carrera.
- [x] Ejecutar build y lint del frontend y `backend/smoke_test.py`; si cambia autenticación, verificar también los flujos de navegador exigidos por `AGENTS.md`.
- [x] Documentar el contrato de API definitivo, configuración, limitaciones y pasos de migración; actualizar `MEMORY.md`.
- [x] Aplicar 005/006/007 al volumen local con autorización y respaldo, y ejecutar la verificación manual de extremo a extremo (reserva real + Meet). Backups en `D:\NURA-respaldos`; cita sintética conservada.
- [x] Ejecutar la ronda manual por API del 07-11-2026: 33/33 casos PASS (seguridad, franjas, horarios, reservas, carreras, virtual+Meet, expiración, propiedad). Datos temporales eliminados y evento de la ronda cancelado; informe en `D:\NURA-respaldos\pruebas_manuales_20261107`.
- [ ] Revisar el diff y excluir secretos, entornos virtuales, datos y archivos generados antes del commit o merge a `develop`.

## Etapa 2A — Integración frontend de la etapa 1 (implementada y verificada en entorno aislado)

### 2A.1 Acuerdos y contrato

- [x] Inventariar las pantallas existentes y las incompatibilidades: agendas ficticias en `PatientAgenda.jsx` y `ProfessionalAgenda.jsx`, duración fija/horarios locales, operaciones locales de cancelar/reagendar/confirmar/rechazar/quitar; autenticación en memoria, API principal en 8000 y agenda independiente en 8001.
- [x] Acordar equipo inicial de una nutrióloga y una psicóloga, sin fijar cantidad máxima ni IDs/nombres; el paciente podrá elegir entre **todas las especialistas activas**, sin exigir una asignación que hoy no existe.
- [x] Acordar nombre del paciente visible únicamente para la especialista en sus propias citas, sin datos clínicos; requiere ampliar el contrato protegido, no es una prestación existente.
- [x] Acordar mostrar hasta 100 citas más recientes (incluidas las anteriores), con aviso de límite y sin llamarlo historial clínico/completo; diferir paginación y relación con expedientes hasta que exista necesidad/definición.
- [x] Elegir e implementar para desarrollo local un origen de agenda separado con CORS restringido al origen configurado.
- [ ] Validar con la persona que cambia el diseño qué componentes/archivos están en edición; acotar la integración a datos, formularios y mensajes de agenda sin reemplazar sus estilos o cambios. Revalidar el diff antes de editar.
- [x] Añadir `VITE_AGENDA_URL` y CORS restringido en agenda; probar preflight local y ajeno. Reutiliza JWT en memoria y bases ya configuradas; sigue pendiente comprobar ambas APIs desde navegador con entorno persistente.
- [x] Implementar catálogo mínimo de **todas** las especialistas activas para pacientes vinculados (`id_especialista`, nombre, especialidad); probar permisos y más de dos especialistas con PostgreSQL aislado.
- [x] Ampliar consulta de citas protegidas con nombre de paciente **solo en citas propias de especialista** mediante vínculo `id_paciente` → `id_usuario` → nombre, sin suponer IDs equivalentes; probar cruce de roles/propiedad con PostgreSQL aislado.
- [ ] Definir tratamiento visible de citas heredadas sin `id_franja` del modelo anterior; no inventar modalidad o especialista.
- [ ] Confirmar que disponibilidad/excepciones del modelo anterior permanecen fuera de la oferta reservable y decidir si se muestran solo como lectura/aviso; no crear controles engañosos de excepción hasta definir su interacción con franjas nuevas y citas.

### 2A.2 Cliente y sesión

- [x] Incorporar funciones de agenda en `frontend/src/services/agenda.js` con JWT en memoria y URL separada; probar requests y estados de error sin persistir token ni enlaces en listas.
- [x] Probar por HTTP/CORS desde el navegador `GET`, `POST` y `PUT` de agenda, encabezados Authorization/Content-Type, cierre y expiración de sesión; diferenciar 401/403/404/409/422/503, error de red y respuesta 200 parcialmente aceptada. Verificado el 9 nov 2026 en base desechable: Authorization y `zona_horaria` presentes, 401/403/404/409 y error de red con reintento.
- [x] Determinar zona IANA del navegador; bloquear agenda si falta, enviar zona explícita y usar instantes UTC/horas locales devueltos. Verificado visualmente en `America/Mexico_City`; falta una prueba entre zonas distintas.

### 2A.3 Agenda profesional

- [x] Sustituir `crearAgendaEjemplo`/`crearDisponibilidadEjemplo` en agenda e indicadores por citas reales (`limite=100`) y franjas propias; mostrar nombre autorizado y aviso de límite, sin cambiar el resto de prototipos.
- [x] Adaptar formulario profesional a fecha o repetición por período/días con hora, duración, zona, modalidades y consultorio; mostrar guardadas/rechazadas por fecha y recargar rango.
- [x] Configurar modalidades/consultorio con `PUT` (409 sin alteración local); no ofrecer edición de horas, eliminación, confirmación/rechazo/reactivación ni reagenda sin API.
- [x] Distinguir carga, error y lista vacía de franjas; no publicar excepciones/modelo anterior como horarios nuevos. Falta inspección manual del caso de fecha mezclada en navegador.

### 2A.4 Agenda del paciente

- [x] Sustituir especialistas ficticias, citas locales y horarios arbitrarios por catálogo real y bloques exactos con duración/modalidad variable; fines de semana sujetos exclusivamente a oferta real.
- [x] Reservar con `POST` de instante UTC exacto, deshabilitar doble envío, refrescar ante 409 y no reintentar automáticamente ante corte de red incierto.
- [x] Alimentar calendario, lista, detalle y portada con datos de agenda; abrir desde «Mi cohorte» el selector general, sin afirmar relación con equipo de ejemplo; pedir `limite=100` y avisar límite no clínico.
- [x] Mostrar presencial confirmada con consultorio y virtual en preparación; elegir una cita del listado y comprobar `/acceso-virtual` antes de pedir `/conferencia` al pulsar «Obtener acceso», con refresco acotado y sin enlace ficticio.
- [x] Retirar botones locales de cancelar/reprogramar y etiquetar avisos como prototipo; no mutar citas reales solo en memoria.

### 2A.5 Verificación y entrega de integración

- [x] Añadir pruebas HTTP simuladas y PostgreSQL aislado para catálogo, nombre/aislamiento, CORS; pruebas Node del cliente y transformaciones de fecha/horario, sin Google real ni volumen de trabajo.
- [ ] Ampliar cobertura automatizada de estados visuales (vacío, carga, error, vínculo ausente, 200 parcial, 409, `preparando`→confirmada, 100 citas); el build/lint no sustituye pruebas de interfaz ni inspección manual. En la verificación del 9 nov se cubrieron error de red/reintento, 409, reserva, detalle, `preparando`→confirmada y ventana estrecha; faltan 200 parcial, 100 citas y vínculo ausente en la UI.
- [x] Ejecutar pruebas de agenda con PostgreSQL aislado, `npm --prefix frontend run build`, `npm --prefix frontend run lint` y `backend/.venv/Scripts/python.exe smoke_test.py` en Windows; advertencia futura Starlette/httpx conocida.
- [x] Verificar en navegador login inválido/válido, perfil protegido, logout y navegación; probar agendas de paciente/especialista persistentes, franjas, reserva presencial y preparación virtual con worker simulado/controlado. Cualquier nuevo evento real de Google requiere autorización explícita. Realizado el 9 nov 2026 con Edge/Playwright, base desechable y autorización para un evento real; evento retirado al terminar.
- [ ] Revisar diff frente al trabajo paralelo de diseño; excluir `.env`, tokens, respaldos, datos de pacientes, volúmenes y builds. Actualizar `README.md`, `DEVELOPING.md` si procede y `MEMORY.md` tras la implementación. No aplicar migraciones a volúmenes existentes ni limpiar datos sin respaldo y autorización.

### 2A.6 Resultados de la verificación aislada (9 nov 2026)

- Contenedor PostgreSQL desechable `nura-e2e` en `127.0.0.1:5434`; no se tocó `NURApostgres` ni su volumen.
- Automático: **110 pruebas Python**, **3 pruebas Node**, build, lint y smoke test PASS.
- API: **11/11** comprobaciones de lectura/permisos/CORS y **15/15** de escritura/conflictos/nombres/estados PASS.
- Navegador (Edge + Playwright, visible): **32 comprobaciones** PASS; login inválido/válido, inicio, calendario/lista, detalle presencial, reserva, persistencia al navegar, virtual en `preparando`, logout, franja profesional, 409, modalidad sin citas, error de red/reintento y Escape.
- Meet real: worker `revisadas=1 confirmadas=1`; enlace coincidente entre API y UI; evento sintético eliminado de Google (`DELETE 204`).
- Evidencias (capturas y resultados) fuera del repositorio en `D:\NURA-respaldos\pruebas_2A_20261109`. No se hizo commit.

## Etapa 2B — Cancelación y reagendamiento (definición/implementación pendientes)

- [x] Acordar plazos mínimos de solicitud de reagenda: 3 horas para especialista y 6 para paciente, con límite inclusivo.
- [x] Acordar cambio de franja pendiente: una solicitud por cita, aplicar el cambio solo si todas aceptan y quedan reagendadas; cualquier rechazo descarta el cambio sin revertir citas ya reagendadas.
- [ ] Acordar quién puede cancelar y definir aceptación/rechazo de reagenda y transiciones de estado.
- [ ] Definir qué ocurre fuera del plazo, liberación de horarios y tratamiento de conflictos.
- [ ] Probar el instante exacto de ambos límites y las diferencias de zonas horarias.
- [ ] Diseñar e implementar las operaciones acordadas, preservando autorización y consistencia bajo concurrencia.
- [ ] Añadir migraciones necesarias, pruebas aisladas y documentación.

## Fuera de alcance de la etapa 2A

Cancelación/reagendamiento hasta acordar 2B; confirmación/rechazo profesional, eliminación de franjas, notificaciones, conversión/CRUD de excepciones anteriores, funciones clínicas adicionales y preparación para producción. La etapa 1 no incluía frontend; la etapa 2A integra únicamente sus capacidades operativas seguras.
