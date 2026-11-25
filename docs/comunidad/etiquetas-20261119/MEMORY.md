# Memoria · Moderación simple y etiquetas

- Trabajo sobre `NURA-facebook-review`, preservando sus cambios locales anteriores.
- Producto/requisitos en `requirements.md`; ejecución según `tasks.md`.
- Entrega inicial sin iniciar/migrar. Autorización posterior: activar localmente y
  publicar en develop; ver `../publicacion-develop-20261124/`. 024 ya aplicada con
  respaldo/restauración aislada real; no repetir al arrancar. Neon no migrado aquí.
- Dos bandejas; estados y acciones históricos se conservan internamente.
- Eliminar etiqueta significa desactivar, nunca borrar publicaciones.
- 24 nov: retomado y completada interfaz/API: Pendientes por aprobar/Otros,
  Aprobar/Quitar, reportes agrupados con detalle paginado; contador por contenido.
- Etiquetas dinámicas, CRUD solo nutrióloga activa; filtro exacto/paginado sin
  inferir etiquetas de rechazos ajenos. 024 + bootstrap 26 listos; 024 aplicada localmente.
- Build/lint, 35 Facebook y 12 Node PASS; smoke auth en TestClient PASS.
- Primera integración: timeout de conexión en caso heredado de apoyos, sin contar
  esa ejecución como PASS. Repetición completa: 59 PASS, navegador omitido (60 casos),
  sin parches de aplicación para ocultar el timeout.
- Docker ya estaba apagado y no se inició. PostgreSQL de prueba es un clúster
  propio temporal (binarios instalados); no es el servicio local del usuario.
- Windows: pg_ctl con stderr=PIPE puede heredar handles y bloquear communicate;
  usar DEVNULL y log del clúster; no cambiar timeouts de la aplicación para taparlo.
