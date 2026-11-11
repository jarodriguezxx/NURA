# Memoria: backend principal

## Estado actual
- La API principal se ensambla en `app/main.py`; la autenticación persistente y el modo demo viven en `app/modules/autenticacion`.
- El entorno local `.venv` se recreó con Python 3.13.4 y las dependencias de `requirements.txt`; `smoke_test.py` pasó en modo demo.
- El 9 nov 2026 se verificó la API principal contra un PostgreSQL desechable en el puerto 5434 (registro, login, perfil y rechazos 401/403) sin tocar el volumen local.
- El 9 nov 2026 se integró el develop remoto (diario, talleres y expedientes) con la agenda 2A y se publicó en `origin/develop` (`9ec267a`); `smoke_test.py` y las 110 pruebas de agenda siguen pasando.
- Repetición 2A en un comando: `D:\NURA-respaldos\pruebas_2A_20261109\scripts\run_e2e.ps1` (contenedor desechable, API y navegador). Validado 11/11 lectura, 15/15 escritura, 18/18 navegador parte 1 y 6/6 parte 3; Meet quedó opcional.
- 10 nov 2026: lectura de Facebook en `app/modules/comunidad`, integrada en la API principal; configuración privada de página en `.env`, sin otro backend Node. Documentación en `docs/FACEBOOK.md`.
- 11 nov: Comunidad ampliada con lotes de seis, cursores firmados, caché/cuotas y hasta tres fijadas persistentes exclusivas de Admin. Migración 008 y Docker 14 aditivos; aplicar `migrate_facebook.py` explícitamente (no se tocó la base real).
- Pasaron 35 pruebas Facebook, 12 de integración (Edge + talleres), smoke, build/lint y regresión de agenda; memoria/requisitos/tareas en `docs/comunidad/`.
- Integración en `integracion/facebook-comunidad`, basada en `origin/develop` (`048fa71`), sin arrastrar la agenda local duplicada. Agenda, frontend de citas y SQL sin cambios respecto de esa base.
- Antes/después: build, lint, smoke, 110 pruebas de agenda, 3 Node, 18 talleres y navegador PASS; después también 14 pruebas Facebook y escenarios UI. Detalles en `docs/INTEGRACION_FACEBOOK.md`.

## Decisiones tomadas
- Se conservó el entorno virtual anterior como `.venv-anterior` para revisar dependencias adicionales antes de retirarlo.
- La selección Facebook vive en auth_db junto al acceso administrativo; guarda IDs públicos/auditoría, nunca tokens ni copias clínicas. Cuotas/caché son por proceso, no una solución distribuida.

## Errores a evitar
- Un entorno virtual puede dejar de funcionar si desaparece el intérprete con el que se creó; comprobar `pyvenv.cfg` antes de reconstruirlo.
- Las dependencias de cada microservicio y las de desarrollo pueden requerir instalación adicional; no asumir que `requirements.txt` las incluye.
- El registro rechaza dominios reservados como `example.test`; usar un dominio sintético normal para pruebas locales.
- El token de página del prototipo estaba expirado al verificar Meta (190/463); renovar fuera de Git. No confundir pruebas simuladas con validación de una página real.
