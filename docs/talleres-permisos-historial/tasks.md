# Tareas: permisos de Drive, requisito Google, reordenar fichas e historial congelado

## Fase 1 — Diagnóstico de base de datos
- [x] `autenticacion/database.py`: `logging.exception` de la causa real antes del 503.
- [x] Mensaje neutral: "No se pudo consultar la base de datos…".
- [x] Reproducir el error y revisar el log; aplicar la migración que falte (respaldar antes,
      ver errores a evitar en `backend/MEMORY.md`). **Resuelto**: a `auth_db` le faltaban las
      migraciones 017–020 de actividades; respaldo en
      `C:\Users\orozc\NURA-respaldos\before_drive_historial_20261114_224429` y aplicadas con
      datos intactos (4 talleres, 1 inscripción).

## Fase 2 — Permisos de Drive + requisito Google
- [x] `drive_service.py`: `asegurar_lectura_publica`, `asegurar_lectura_correo`,
      `quitar_lectura_publica` (idempotentes, best-effort, no-op en mock).
- [x] `service.py`: recurso en ficha vista_previa → público al subir; toggle de `vista_previa`
      ajusta permisos de los recursos de esa ficha.
- [x] `service.py`: lector por correo a inscritas (lazy al servir el curso y el recurso) y
      revocación al retirar del taller (`unroll`).
- [x] `service.py`: evidencia → lector al correo de la dueña al subir (y lazy al verla).
- [x] `service.py`: requisito de cuenta Google vinculada en ver taller inscrito, recursos y
      envío de evidencias (paciente), con salvaguarda si Google no está configurado.
- [x] `docs/GOOGLE_DRIVE.md`: jerarquía, regla de permisos y requisito.

## Fase 3 — Reordenar fichas
- [x] Causa raíz del "reordenar no funciona": CORS de `app/main.py` no incluía `PUT` en
      `allow_methods`; el preflight del navegador rechazaba el reorden (único endpoint PUT)
      antes de llegar a la API. Agregado y cubierto por `smoke_test.py` (preflight PUT 200).
- [x] `TallerDetalle.jsx`: flechas ↑↓ por ficha que llaman a `moverActividad` (±1).
- [x] Mecanismo único: se quitó el asa de arrastre por redundancia (decisión de la clienta);
      se eliminaron estados y handlers de drag (`arrastrando`, `sobre`, `soltarActividad`).
- [x] Verificación en vivo del endpoint contra el backend corriendo: PUT 200 y orden persistido.

## Fase 4 — Historial congelado + nueva edición
- [x] Congelar `Cerrado`: `update_workshop`, `create_activity`, `update_activity`,
      `delete_activity`, `reorder_activities`, recursos (alta/enlace/baja/edición),
      `update_evidence` y `delete_evidence` → 409 con mensaje claro.
- [x] `duplicate_workshop` + ruta `POST /api/v1/workshops/{id}/edicion` (duplicar taller,
      fichas y recursos; sin inscripciones/evidencias/carpetas; estado Borrador).
- [x] `TallerDetalle.jsx`: botón "Crear nueva edición" en cursos Cerrado y aviso/controles
      ocultos al estar congelado.
- [x] Verificación: build + lint + smoke del backend.

## Verificación
- [x] `taller_smoke_test.py` (24 tests, incluye el nuevo requisito Google y el congelamiento).
- [x] `actividades_smoke_test.py` (esquema mínimo con `cuenta_social` y pacientes linkeadas).
- [x] `smoke_test.py` de arranque/login/perfil; build + lint del frontend.
- [ ] Prueba en navegador con la clienta (login válido/inválido, perfil, dashboard,
      verificación de permisos en Drive real).

## Cierre
- [x] `MEMORY.md` de backend y frontend actualizados.
- [ ] Cambios sin commitear en `develop`: dejar que la clienta los revise antes del commit.
