# Memoria: agenda

## Estado actual
- Etapa 1: servicio FastAPI independiente con franjas, horarios libres, reservas propias y cola persistente para Meet. Informe en `REPORT.md`.
- Migraciones 005–007 ya aplicadas al volumen local con respaldo previo; 08–10 son equivalentes de instalación nueva. Una cita y su evento técnico sintéticos se conservan: no modificarlos sin permiso.
- Etapa 2A: frontend conectado a catálogo, franjas, horarios, citas y acceso virtual mediante `VITE_AGENDA_URL`; CORS restringido por `FRONTEND_ORIGIN`. JWT permanece en memoria; la agenda exige cuentas y vínculos persistentes.
- `GET /api/agenda/especialistas` devuelve todas las especialistas activas al paciente vinculado. Listado/detalle de citas propias de especialista añaden `nombre_paciente` desde el vínculo; pacientes no reciben ese campo ni datos clínicos.
- Se muestran hasta 100 citas recientes, incluidas anteriores, con aviso de límite. Cancelación, reagendamiento, aprobación y eliminación no son operativas en la UI.
- Verificación 2A del 9 nov 2026 en entorno aislado: 110 pruebas Python, 3 Node, build, lint y smoke PASS; API 11/11 de lectura/permisos/CORS y 15/15 de escritura; navegador 32/32 con Edge/Playwright visible; el worker de Meet confirmó 1 cita virtual y el evento real se eliminó de Google (`DELETE 204`). No se tocó el volumen local.
- Evidencias fuera del repositorio en `D:\NURA-respaldos\pruebas_2A_20261109`. Playwright se instaló con `--no-save`; no está en `package.json` ni en el lockfile.
- Integración del 9 nov 2026: develop remoto (talleres, diario y expedientes) fusionado con 2A; se conservó su diseño de dashboard y la Agenda quedó conectada al API real. Publicado en `origin/develop` (`9ec267a`).
- Repetición 2A adaptada a develop: `run_e2e.ps1` (en `D:\NURA-respaldos\pruebas_2A_20261109\scripts`) usa fechas relativas +7/+9/+10, menú «Agenda», nuevo Inicio y logout desde el menú de cuenta. Evidencias en `..._repeticion`; Meet es opcional con `-WithMeet`.

## Decisiones tomadas
- Equipo inicial: una nutrióloga y una psicóloga, sin límite fijo ni asignación inventada; «Agendar con ella» abre selección general.
- Instantes UTC y zona IANA explícita; franjas antiguas y excepciones no se convierten ni se mezclan en fechas de reserva.
- Presencial se confirma de inmediato; virtual permanece `preparando` hasta confirmación real del worker, sin enlace inventado. La API revalida acceso al unirse.
- Etapa 2B reserva cancelación y reagenda para contrato posterior (plazos acordados: 3 h especialista / 6 h paciente, inclusivos); paginación y expedientes quedan diferidos.
- La verificación de 2A usó un PostgreSQL desechable en 5434 y cuentas sintéticas; el navegador se condujo con el Edge del sistema mediante `playwright-core --no-save`. Los correos de prueba usan `@nura-demo.mx`.
- Las migraciones 2A conservan 005–007 aunque develop usa esos mismos prefijos para talleres y diario (nombres distintos y aplicación manual); revisar el orden antes de aplicarlas juntas.

## Errores a evitar
- No asumir equivalencia de IDs de cuenta, paciente y especialista ni usar la ruta administrativa como catálogo público.
- No interpretar lista vacía o fallo de servicio como disponibilidad libre; 200 parcial de franjas no significa éxito total.
- No confirmar virtual sin Meet válido, repetir reservas automáticamente tras timeout incierto ni crear otro evento Google sin autorización.
- No reintroducir horarios/citas ficticios como datos reales ni prometer funciones sin API; preservar diseño y cambios paralelos.
- No usar dominios reservados como `example.test` en el registro; el validador los rechaza. Usar un dominio sintético normal.
- En formularios con `<label>` envolvente y `<select>`, `getByLabel` con `exact` puede incluir el texto de las opciones; usar regex o un selector por id.
- No incluir `.env`, credenciales, tokens, datos personales, respaldos, builds ni volúmenes en Git.
- El entrypoint de PostgreSQL reinicia el servidor tras los scripts de init; esperar dos veces «ready to accept connections» antes de migrar o sembrar.
