# NURA — Contexto de la ventana (2026-11-11)

Documento de traspaso: qué se hizo, qué se decidió y en qué punto queda el trabajo.
Sustituye a la memoria de conversación; no contiene secretos ni datos de pacientes.

---

## 1. Objetivo de esta ventana

Continuar la **etapa 2B del backend de agenda**: solicitudes de cita, aceptación/rechazo,
cancelación, manejo de Google Meet y reagendas **incluyendo cambios de franja**
(cuando el especialista modifica el horario de una franja que ya tiene citas).

El frontend se está desarrollando **en otra sesión de OpenCode**:
**esta ventana no ha tocado `frontend/`**.

---

## 2. Alcance y límites

- Trabajo centrado en `backend/schedule_service`.
- No se sobrescribe ni se edita el trabajo de la otra sesión sobre
  `frontend/src/modules/profesional/agenda/ProfessionalAgenda.jsx`.
- Notificaciones por WhatsApp/email: **aplazadas** (si Google falla, la notificación posterior queda pendiente).
- No se inventan funciones clínicas, permisos profesionales ni promesas de producción.
- Rama `develop` con muchos cambios **sin commitear**. Nada commiteado ni pusheado.
- **No se ha creado ni borrado ningún evento real de Google** en toda la ventana (todo simulado).

---

## 3. Reglas de negocio acordadas

| Regla | Valor | Inclusivo |
|---|---|---|
| Anticipación mínima para pedir cita | 2 h | sí |
| Vigencia de una solicitud pendiente (retiene el hueco) | 2 h | — |
| Cancelación por cualquiera de las partes | hasta 2 h antes | sí |
| Reagenda solicitada por paciente | hasta 6 h antes | sí |
| Reagenda solicitada por especialista | hasta 3 h antes | sí |

Otras reglas:

- La **paciente elige modalidad** (presencial/virtual) al solicitar.
- Presencial usa el **consultorio fijo** configurado del especialista.
- El especialista **debe aceptar** una solicitud nueva antes de confirmarla.
- El Meet virtual **solo se crea tras la aceptación**.
- El **rechazo exige motivo** y una sugerencia: bloque libre **o** propuesta manual fuera de
  las franjas existentes sin solaparlas. La sugerencia **reserva** el hueco y la paciente
  acepta o rechaza.
- Cancelar una cita virtual **encola** el retiro del Meet; la respuesta dice
  "retiro pendiente", nunca "completado".
- Reagenda virtual: se crea el evento/Meet nuevo y **después** se retira el antiguo.
  La cita y el Meet originales siguen vivos hasta que el nuevo Meet esté listo.
- Retiros de Meet en estado incierto quedan **pendientes**, no se declaran exitosos.

---

## 4. Decisión clave de esta ventana: bloqueo durante cambios de franja

Pregunta que estaba abierta: *"mientras las pacientes responden, ¿bloqueamos nuevas
reservas en toda esa franja?"*

**Respuesta del usuario: sí, es buena la recomendación.**

Implementado como:

- Mientras un `cambio_franja` está en estado `pendiente` o `revision`, **toda la franja**
  deja de ofrecerse para nuevas reservas (franja completa, no solo el hueco afectado).
- **No se alteran** las citas ya existentes: siguen válidas hasta que se resuelva el cambio.
- El filtro se aplica en disponibilidad, creación de citas, contrapropuestas y reagendas,
  y la franja se marca con `cambio_pendiente` en el listado.
- Se edita la franja queda bloqueado con 409 mientras haya un cambio activo.
- Si **no hay citas afectadas**, el cambio se aplica de inmediato (`estado = aplicado`).

---

## 5. Decisiones técnicas y su porqué

- **Cita original conservada hasta tener el Meet nuevo** (reagenda virtual): evita dejar a la
  paciente sin enlace si Google falla. Confirmación final atómica: confirmar nueva, cancelar
  antigua, encolar retiro del evento viejo.
- **Cola persistente de retiros** con bloqueo por cita, reintentos y backoff: un fallo de
  Google no se pierde ni se marca como éxito.
- **Aceptación virtual devuelve `estado: "preparando"`**; el worker finaliza cuando existe
  un Meet válido.
- **Cambio de franja con estado propio** (`pendiente/revision/aplicado/descartado`) y tabla
  puente `cambio_franja_cita` que enlaza cada cita afectada con su `reagenda`.
- **Aplicación solo si todas aceptan**; cualquier rechazo descarta el cambio **sin deshacer**
  reagendas ya completadas.
- **`limpieza_pendiente`** permite cancelar, en pasadas posteriores del worker, las
  solicitudes aún no completadas de un cambio descartado (incluido el retiro del Meet de la
  propuesta virtual) sin tocar reagendas ya aceptadas.
- **Doble bloqueo** `pg_advisory_xact_lock(73643, id)` + bloqueo de agenda existente para
  serializar cambios de franja por especialista.
- **`revision`** es el estado seguro cuando algo no cuadra (franja modificada, citas
  inconsistentes, solapamiento): no se aplica nada y queda para revisión humana.

---

## 6. Estado del trabajo

### Completado (verificado)

1. Rutas de configuración de consultorio + migración 011.
2. Anticipación mínima de 2 h en disponibilidad y creación de solicitudes.
3. Solicitudes pendientes, worker transaccional de vencimiento, aceptación del especialista,
   rechazo con contrapropuesta, huecos propuestos y decisión de la paciente.
4. Cancelación: solicitud pendiente, cita presencial confirmada y cita virtual con identidad
   de Meet verificable.
5. Cola persistente de retiros de Meet, bloqueo por cita, reintentos/backoff y
   `GET /api/agenda/citas/{id_cita}/retiro-meet`.
6. Reagenda **presencial individual**: plazos 6 h/3 h, retención de hueco, aceptar/rechazar,
   vencimiento, interacción con cancelaciones y pruebas de concurrencia.
7. Reagenda **virtual individual** con migraciones 016–017 (mantener original hasta Meet nuevo).
8. **Cambios de franja multi-cita** (nuevo en esta ventana):
   - `backend/migrations/018_schedule_cambios_franja.sql` y `docker-init/21-schedule_cambios_franja.sql`.
   - `app/cambios_franja.py`: iniciar cambio, consultar, reagendar cita afectada, descartar,
     listar cambios de una franja.
   - `app/cambios_franja_estado.py`: descarte en cascada al rechazar/vencer/cancelar/fallar.
   - `app/cambios_franja_worker.py`: evaluación de consenso, aplicación y limpieza.
   - Filtro de bloqueo por cambio activo en `horarios.py`, `citas.py`, `contrapropuestas.py`,
     `reagendas.py` y `franjas.py`.
   - `worker_solicitudes.py` ejecuta también la pasada de cambios de franja.
   - Enlaces de estado añadidos en `reagendas.py`, `citas.py`, `solicitudes_expiracion.py`,
      `meet_queue.py`; `test/test_meet_queue.py` ajustado (`scalars()` en el doble de prueba).

### Verificación ejecutada al cerrar la ventana

- `python -m unittest` (suite unitaria): **150 tests OK**.
- `test/test_postgres_isolated.py`: **OK** (PostgreSQL desechable, migraciones hasta 018 incluidas).
- _(En ventanas anteriores)_ build/lint del frontend, smoke test del backend y pruebas de
  integración PostgreSQL.

### Pendiente

- **Pruebas dedicadas de cambio de franja**: todas aceptan, alguna rechaza, vencimiento y
  concurrencia. Hoy solo está cubierto por la suite existente y la integración aislada.
- **Actualizar documentación**: `TASKS.md`, `README.md` del servicio, `MEMORY.md`,
  `REQUIREMENTS` y doc de Google Meet con el flujo de cambios de franja y sus endpoints.
- **Política segura de cierre** para retiros de Meet en estado incierto (sigue sin definir).
- **Verificación integrada real con Google**: completada el 11-11-2026 con autorización, eventos sintéticos y PostgreSQL desechable; ambos eventos fueron retirados y la base temporal se eliminó.
- **Migraciones 011–018:** sus estructuras están presentes en `schedule_db` local según verificación de solo lectura del 11-11-2026; no se volvieron a ejecutar en esta sesión. Respaldo actual legible: `D:\NURA-respaldos\schedule_db_current_20261111_231643.dump`.
- **Coordinar contrato de API con la sesión de frontend** (ver sección 8).

### Bloqueado / abierto

- Nada bloqueante ahora mismo; el bloqueo anterior (franja durante cambio) quedó resuelto.
- El cierre automático de retiros inciertos no se hará sin una política definida.

---

## 7. Endpoints nuevos o modificados

Nuevos (cambios de franja):

- `POST /api/agenda/franjas/{id_franja}/cambios` — inicia el cambio (201). Devuelve
  `{id_cambio, id_franja, estado, citas_afectadas}`; estado `aplicado` si no hay citas afectadas.
- `GET /api/agenda/cambios-franja/{id_cambio}` — estado + citas afectadas y su reagenda.
- `POST /api/agenda/cambios-franja/{id_cambio}/reagendas` — reagenda de una cita afectada
  (`id_cita` + `inicio_utc`).
- `POST /api/agenda/cambios-franja/{id_cambio}/descartar` — abandona el cambio.
- `GET /api/agenda/franjas/{id_franja}/cambios` — historial (máx. 100).

Modificados (afectan al frontend):

- `POST /api/agenda/citas` → solicitud con `estado: "pendiente"` y `solicitud_vence`.
- Aceptación de reagenda virtual → `estado: "preparando"` (el worker la finaliza).
- Listados de franjas incluyen `cambio_pendiente`.
- Listado de reagendas incluye `id_cambio` (cuando la reagenda pertenece a un cambio).
- Los listados de citas incluyen retenciones de reagenda pendientes; hay que correlacionarlas
  con `GET /api/agenda/reagendas`.
- Cancelar una cita virtual responde con retiro **pendiente**.

---

## 8. Notas para la sesión de frontend

- El contrato antiguo de `POST /api/agenda/citas` está **roto a propósito**: ahora nace pendiente.
- Hay que reflejar `pendiente` → `preparando` → `confirmada` en estados de cita/reagenda.
- Mostrar y explicar bloqueo de franja ("cambio en curso") y permitir descartar el cambio.
- Tras un cambio multi-cita, la UI debe listar citas afectadas y su reagenda asociada.
- No asumir que un retiro de Meet ya ocurrió: mostrar "retiro pendiente".

---

## 9. Migraciones

| Archivo | Contenido |
|---|---|
| `011_schedule_consultorio.sql` | Consultorio fijo del especialista |
| `016_…`, `017_…` | Reagenda virtual (preparando / Meet) |
| `018_schedule_cambios_franja.sql` | `cambio_franja`, `cambio_franja_cita`, índices |
| `docker-init/21-schedule_cambios_franja.sql` | Equivalente para el init de Docker |

`018` requiere `016` y `017`. Las estructuras de 011–018 se confirmaron en el volumen local el 11-11-2026. La verificación incluyó tablas/columnas e índices clave; no se reejecutaron los scripts.

Antes de aplicar: **backup**, revisión del SQL y autorización del usuario.

---

## 10. Verificación recomendada tras retomar

```powershell
# Backend (Windows)
cd backend\schedule_service
..\.venv\Scripts\python.exe -m unittest discover -s test -t . -q
..\.venv\Scripts\python.exe -m unittest -v test.test_postgres_isolated
..\.venv\Scripts\python.exe smoke_test.py

# Frontend (otra sesión)
npm --prefix frontend run build
npm --prefix frontend run lint
```

En el navegador: login inválido y válido, perfil protegido, logout y navegación del dashboard
(obligatorio si se toca autenticación).

---

## 11. Riesgos y errores a evitar

- **No mezclar versiones de workers** con el código nuevo: el bloqueo por cita es lo que evita
  carreras. Parar workers antiguos y esperar llamadas en vuelo antes de desplegar.
- No declarar un retiro de Meet como hecho si Google no confirma: encolar y reintentar.
- No aplicar el cambio de franja si alguna cita afectada no está confirmada, está fuera de
  plazo o tiene modalidad desconocida: usar `revision`.
- No deshacer reagendas ya aceptadas al descartar un cambio (así se acordó).
- No tocar `frontend/` desde esta sesión.
- No commitear `.env`, entornos virtuales, claves, builds ni datos de pacientes.
- No tocar `main` sin petición explícita.

---

## 12. Archivos clave

Backend (`backend/schedule_service/`):

- `app/citas.py` — solicitud, cancelación, aceptación, estado de retiro.
- `app/reagendas.py` — reagenda individual presencial/virtual + decisión.
- `app/cambios_franja.py` — cambios de franja y reagendas de citas afectadas.
- `app/cambios_franja_estado.py` — descarte en cascada.
- `app/cambios_franja_worker.py` — consenso, aplicación atómica y limpieza.
- `app/meet_queue.py` — creación de Meet y cierre atómico de reagenda virtual.
- `app/retiros_meet.py` — cola persistente de retiros y validación de identidad Meet.
- `app/contrapropuestas.py` — rechazo, contrapropuesta manual/bloque y decisión.
- `app/solicitudes_expiracion.py` — vencimientos de solicitudes y retenciones.
- `app/franjas.py`, `app/horarios.py` — disponibilidad y filtros de bloqueo.
- `worker_meet.py`, `worker_solicitudes.py` — workers.
- `test/test_postgres_isolated.py`, `test/pruebas_reagendas_postgres.py`,
  `test/pruebas_reagendas_virtuales_postgres.py` — escenarios PostgreSQL.

## Cambio de organización de tests

Los archivos de prueba del servicio se agrupan en `test/`; ejecutar `python -m unittest
discover -s test -t .` desde `backend/schedule_service`. La integración PostgreSQL usa
`python -m unittest test.test_postgres_isolated`.
- `TASKS.md`, `README.md`, `MEMORY.md` — estado y contrato (a actualizar).

Frontend (otra sesión, **no editar aquí**):

- `frontend/src/modules/profesional/agenda/ProfessionalAgenda.jsx`

---

## 13. Próximos pasos

1. El contrato de backend está documentado en `README.md` y resumido en la sección 8 para la sesión de frontend; el alcance de esta sesión no incluye editar `frontend/`.
2. Las migraciones 011–018 ya están presentes en el volumen local según comprobación de solo lectura; el respaldo actual está en `D:\NURA-respaldos\schedule_db_current_20261111_231643.dump`. No repetirlas.
3. Tras adaptar el frontend y autorizar la operación de base, verificar la integración completa; mantener workers antiguos detenidos al desplegar la nueva versión.
