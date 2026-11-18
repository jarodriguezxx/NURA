# Rama social_done

## Publicación autorizada · 18 nov 2026
- Base exacta: `origin/develop` en `62da005f9ccbb30a14dab4305d1f152464a2b0a1`.
- Aplicados sobre ella los cambios aprobados de Facebook/Foro y tema, conservando
  los commits recientes de Agenda; aplicación de tres vías sin conflictos.
- Se publica solo `social_done`: no fusionar ni empujar a develop/main.
- El worktree activo `NURA-facebook-review` conserva su versión y sus archivos locales;
  no se traslada la evaluación `prueba-jaime` ni se reinician servicios al publicar.

## Incluido
- Facebook: nueve por página, flechas, sin banner y fijadas primero.
- Foro: revisión previa de publicaciones/comentarios/ediciones, etiquetas opcionales,
  tarjetas de rechazo sin datos ajenos y motivos privados en la campana del autor.
- Nutrióloga: cola/contador y decisiones versionadas; aprobar/restaurar sin comentario,
  otras decisiones con motivo y auditoría persistente.
- Encabezado compacto, popovers opacos y tema inmediato por navegador; público claro.
- Migraciones 022/023 y bootstrap equivalentes, pruebas y documentación de los cambios.

## Verificación sobre esta base
- Build/lint/smoke: PASS; 35 Facebook y 7 Node Agenda: PASS.
- Agenda Python: 157/157 PASS en PostgreSQL aislado, Google real desactivado.
- Los 47 casos de API/PostgreSQL restantes pasaron, incluidos cursos/PDF, pagos,
  diario, reseñas, privacidad y concurrencia. Los cinco recorridos Edge pasaron
  en la repetición completa del caso de navegador.
- La primera ejecución del caso de navegador agotó el tiempo al esperar la respuesta
  del login administrativo; no se contó como PASS. La repetición sin cambios de código
  pasó los cinco scripts; no se parcheó la aplicación para ocultar el timeout.
- Revisión de secretos/generados/exclusiones: PASS. Agenda y expedientes, fuera de
  los puntos de convivencia del dashboard, idénticos a `origin/develop`.
- Se conserva el aviso heredado de bundle >500 kB y la alerta de Vite; no actualizar
  dependencias ni ejecutar `npm audit fix --force` dentro de esta publicación.

## Exclusiones y operación
No se incluyen `.env`, tokens, OAuth, venv, node_modules, builds, capturas, dumps,
datos de pacientes ni registros de la base local. Se mantienen sin publicar los
documentos manuales/de preparación y la memoria operativa local de Agenda.
Los informes de las implementaciones anteriores describen su validación y activación
local antes de esta autorización de publicación; no significan que otra instalación
ya esté migrada. Respaldar y aplicar migraciones explícitamente en cada equipo.
