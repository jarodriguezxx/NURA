# Memoria: backend principal

## Estado actual
- Actividades próximas tiene catálogo para pacientes y postulaciones persistentes en revisión. Lee los talleres publicados con fecha futura o sin fecha, sin exponer materiales privados. Aplica la migración 012 en auth_db. La aprobación, el pago y los demás tipos de actividad quedan por integrar con el equipo.
- El 10 nov 2026 se resolvió el conflicto documental al integrar la agenda remota con reseñas, acceso unificado y diario automático. El README conserva la agenda conectada y el diario compartido con la nutrióloga activa.
- La API principal se ensambla en `app/main.py`; la autenticación persistente y el modo demo viven en `app/modules/autenticacion`.
- El entorno local `.venv` se recreó con Python 3.13.4 y las dependencias de `requirements.txt`; `smoke_test.py` pasó en modo demo.
- El 9 nov 2026 se verificó la API principal contra un PostgreSQL desechable en el puerto 5434 (registro, login, perfil y rechazos 401/403) sin tocar el volumen local.
- El 9 nov 2026 se integró el develop remoto (diario, talleres y expedientes) con la agenda 2A y se publicó en `origin/develop` (`9ec267a`); `smoke_test.py` y las 110 pruebas de agenda siguen pasando.
- Repetición 2A en un comando: `D:\NURA-respaldos\pruebas_2A_20261109\scripts\run_e2e.ps1` (contenedor desechable, API y navegador). Validado 11/11 lectura, 15/15 escritura, 18/18 navegador parte 1 y 6/6 parte 3; Meet quedó opcional.

## Decisiones tomadas
- Se conservó el entorno virtual anterior como `.venv-anterior` para revisar dependencias adicionales antes de retirarlo.

## Errores a evitar
- Un entorno virtual puede dejar de funcionar si desaparece el intérprete con el que se creó; comprobar `pyvenv.cfg` antes de reconstruirlo.
- Las dependencias de cada microservicio y las de desarrollo pueden requerir instalación adicional; no asumir que `requirements.txt` las incluye.
- El registro rechaza dominios reservados como `example.test`; usar un dominio sintético normal para pruebas locales.
