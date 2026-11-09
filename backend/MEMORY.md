# Memoria: backend principal

## Estado actual
- La API principal se ensambla en `app/main.py`; la autenticación persistente y el modo demo viven en `app/modules/autenticacion`.
- El entorno local `.venv` se recreó con Python 3.13.4 y las dependencias de `requirements.txt`; `smoke_test.py` pasó en modo demo.
- El 9 nov 2026 se verificó la API principal contra un PostgreSQL desechable en el puerto 5434 (registro, login, perfil y rechazos 401/403) sin tocar el volumen local.
- El 9 nov 2026 se integró el develop remoto (diario, talleres y expedientes) con la agenda 2A y se publicó en `origin/develop` (`9ec267a`); `smoke_test.py` y las 110 pruebas de agenda siguen pasando.

## Decisiones tomadas
- Se conservó el entorno virtual anterior como `.venv-anterior` para revisar dependencias adicionales antes de retirarlo.

## Errores a evitar
- Un entorno virtual puede dejar de funcionar si desaparece el intérprete con el que se creó; comprobar `pyvenv.cfg` antes de reconstruirlo.
- Las dependencias de cada microservicio y las de desarrollo pueden requerir instalación adicional; no asumir que `requirements.txt` las incluye.
- El registro rechaza dominios reservados como `example.test`; usar un dominio sintético normal para pruebas locales.
