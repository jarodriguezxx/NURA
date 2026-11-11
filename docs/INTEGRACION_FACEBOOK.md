# Revisión de integración · 10 noviembre 2026

> Informe histórico de la primera integración. La ampliación del 11 de noviembre
> (seis por lote, fijadas y administración) se documenta en [comunidad/tasks.md](comunidad/tasks.md)
> y [FACEBOOK.md](FACEBOOK.md).
> La posterior actualización con el develop completo del equipo está en
> [comunidad/INTEGRACION_DEVELOP.md](comunidad/INTEGRACION_DEVELOP.md).

## Git y alcance

- Base verificada con `git ls-remote` y `git fetch`: `origin/develop`,
  `048fa71e5bf9cb16ac5f14e443930ef8e2f3d4de`.
- Resultado local en la rama `integracion/facebook-comunidad`, carpeta hermana
  `NURA-facebook-review`. Sin push ni cambios a `develop` o `main`.
- La carpeta original `NURA` conserva su merge pendiente de `origin/develop`
  hacia `feature/agenda`, sus tres conflictos y el stash. No se ejecutó abort,
  reset, rebase ni resolución parcial sobre ella.
- El único commit local no contenido en develop, `aceb0d9`, solo modificaba
  agenda y su inicialización SQL. Por la autorización para descartarlo de esta
  integración, se partió directamente de develop sin incorporarlo: no era
  necesario fabricar otro merge ni arriesgar cambios del compañero.
- Se preservan sin diferencias `backend/schedule_service`, migraciones,
  `docker-init`, ambas agendas del frontend y `frontend/src/services/agenda.js`.
- Respaldo externo: `%LOCALAPPDATA%\Temp\opencode\nura-integracion-20261110`:
  bundle completo verificado, parches, índice y metadatos del merge original.
  También contiene evidencias de navegador con datos sintéticos. No versionar.
- Se copiaron las configuraciones privadas originales a los `.env` ignorados de
  la carpeta de revisión, añadiendo solo la configuración Facebook del prototipo
  al backend. Los archivos fuente no se modificaron ni se versionaron secretos.

## Pruebas de integridad

| Comprobación | Develop limpio (antes) | Integración (después) |
| --- | --- | --- |
| Build y lint frontend | PASS | PASS |
| Node `test:agenda` | 3 PASS | 3 PASS |
| `backend/smoke_test.py` | PASS | PASS |
| Pruebas unitarias HTTP de agenda | 109 PASS | 109 PASS |
| `test_postgres_isolated` de agenda | PASS | PASS |
| `taller_smoke_test.py` | 18 PASS | 18 PASS |
| Edge: login inválido/válido, perfil 401, navegación y logout | PASS | PASS |
| `facebook_smoke_test.py` (Meta simulado) | No existía | 14 PASS |
| Facebook en Edge: carga, éxito, vacío, error, reintento y red | No existía | PASS |
| Muro/testimonios conservados, texto sin ejecutar HTML, móvil | No existía | PASS |

Se utilizó PostgreSQL 18.6 en contenedores desechables y una base
`nura_auth_test_facebook_integridad`; no se usaron bases ni volúmenes clínicos.
Los primeros intentos de integración agotaron el tiempo descargando la imagen;
se repitieron una vez disponible y pasaron antes y después.

Las pruebas de navegador simulan únicamente Facebook; login y perfil usan la API
real en modo demo explícito. La agenda real y sus permisos se ejercitan mediante
sus pruebas PostgreSQL aisladas. No se crearon eventos de Google ni publicaciones
en Meta. Se conservaron dependencias y lockfile del frontend sin cambios.
Al terminar se detuvieron los servidores de prueba y se retiraron sus contenedores
y volúmenes desechables.

## Pendientes que requieren revisión

- Meta real rechazó el token del prototipo: HTTP 401, código 190, subcódigo 463
  (expirado). Renovarlo en Meta y actualizar únicamente el `.env` privado; no se
  ha acreditado la lectura feliz contra una página real con un token vigente.
- `npm audit` ya reportaba Vite 8.1.0 con una vulnerabilidad de severidad alta
  antes de integrar; no se aplicó `audit fix --force` ni una actualización fuera
  de alcance. Revisar una actualización compatible en una tarea separada.
- El build conserva la advertencia previa de bundle mayor a 500 kB. Las pruebas
  Python muestran una advertencia de deprecación de Starlette/httpx sin fallos.
- El merge original sigue pendiente deliberadamente. Revisar esta rama antes
  de decidir cómo sustituir la carpeta original o publicar un PR hacia develop.
