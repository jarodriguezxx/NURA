# Resultado · moderación simple y etiquetas

Retomado y completado el 24 nov 2026 sobre `NURA-facebook-review`.

**Autorización posterior del 24 nov:** el usuario pidió activar localmente, migrar
con respaldo y publicar en develop. 024 aplicada con restauración aislada verificada;
programa local activo. Esta sección registra la entrega inicial, no una restricción
actual. Seguimiento: `../publicacion-develop-20261124/`.

## Implementado
- Solo «Pendientes por aprobar» y «Otros». Los reportes se agrupan por contenido;
  sus motivos y snapshots se abren en la tarjeta con paginación independiente.
- Solo Aprobar/Quitar en la interfaz, también en el Foro. Quitar exige motivo
  privado; aprobar no. Los aliases/estados históricos permanecen para compatibilidad
  y auditoría; no se convierten ni borran los registros existentes.
- El contador cuenta contenidos por revisar, no reportes duplicados.
- La nutrióloga activa crea, renombra y elimina etiquetas; validación servidor,
  duplicados por mayúsculas, límite 2–32. Eliminar desactiva, renombrar conserva
  referencias y versiones; no se publica contenido pendiente al renombrar.
- Selector dinámico de etiqueta opcional al publicar y selector «Todas las etiquetas»
  para buscar. Filtrado exacto en servidor y cursor reiniciado al cambiar filtro.
- Rechazos ajenos no pueden revelar su etiqueta por inferencia mediante filtros.
  Etiquetas anteriores de contenido aprobado siguen buscables.

## Verificación sin iniciar la aplicación
- `npm --prefix frontend run build` y `lint`: PASS.
- `node --test frontend/tests/foro.test.mjs frontend/tests/agenda.test.mjs`:
  12 PASS (5 cliente/contrato Foro + 7 Agenda).
- `backend/facebook_smoke_test.py`: 35 PASS.
- Smoke equivalente de autenticación ejecutado en TestClient: health, login
  inválido/válido en tres roles, perfil, JWT ausente/inválido/expirado/falso y CORS:
  PASS, sin Uvicorn. `smoke_test.py` HTTP no se ejecuta porque abre un servidor.
- Integración PostgreSQL: primera ejecución útil 56 PASS, 1 navegador omitido y
  1 timeout de conexión en la preparación de la prueba heredada de apoyos; no es PASS.
  Repetición completa: **60 casos, 59 PASS y navegador omitido, sin fallos** (331 s).
  Incluye concurrencia de etiquetas y no recrear etiquetas iniciales renombradas.
  No se cambió la aplicación para ocultar el timeout anterior.
- El clúster inicial de pruebas requirió corregir un handle heredado de pg_ctl en
  Windows; se detuvo expresamente el clúster propio antes de repetir.
- Browser scripts actualizados y nuevo `etiquetas.browser.cjs` preparado: **no
  ejecutados**, para respetar la indicación de no iniciar Vite/Uvicorn.

## Estado de entrega inicial · antes de la autorización posterior
- Migración `backend/migrations/024_foro_etiquetas.sql` y bootstrap
  `docker-init/26-foro-etiquetas.sql`. Ambos migradores del Foro la incluyen.
- **NO aplicada a auth_db local.** Antes de iniciar esta versión se necesita
  respaldo/revisión/autorización para migrar; no arrancar con el esquema anterior.
- Docker estaba apagado al retomar. No se inicia Docker ni la aplicación.
- No se accede al PostgreSQL del servicio instalado: las pruebas crean su propio
  clúster temporal y bases `nura_auth_test_*`, que se detienen/eliminan al terminar.
- Sin commit/push ni cambios en develop/main. Se conserva todo el trabajo local previo.
- Se mantiene el aviso heredado de bundle >500 kB; no se cambian dependencias.
