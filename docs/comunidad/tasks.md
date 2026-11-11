# Tareas de implementación

Basadas en `requirements.md`. Marcar solo lo comprobado; registrar bloqueos reales.

- [x] T01. Leer estado, memorias y código; documentar producto, requisitos y alcance.
- [x] T02. Preparar guía para reunión y operación segura de tokens Meta.
- [x] T03. Añadir migración aditiva de fijadas y auditoría, con aplicación explícita.
- [x] T04. Implementar almacenamiento global con límite transaccional e idempotencia.
- [x] T05. Implementar feed de seis, fijadas antiguas y cursor seguro sin duplicados.
- [x] T06. Endurecer proveedor: caché, cuotas, presupuesto temporal, proof, URLs y errores.
- [x] T07. Añadir rutas administrativas con autorización real y cliente API compartido.
- [x] T08. Implementar Facebook inicial, navegación preservada, tarjetas y carga progresiva.
- [x] T09. Añadir administración de fijadas y manejo de Meta no disponible.
- [x] T10. Ejecutar pruebas de backend e integración PostgreSQL desechable.
- [x] T11. Ejecutar build, lint, smoke y regresión de navegador escritorio/móvil.
- [x] T12. Revisar alcance/secretos; actualizar memoria, instrucciones y resultados.

## Resultado de verificación inicial · antes de incorporar develop
- Build y lint PASS; se conserva la advertencia previa de bundle >500 kB.
- Smoke principal PASS; Facebook: 35 pruebas unitarias/contrato PASS.
- PostgreSQL aislado: 12 pruebas PASS, incluyendo navegador Edge y regresión de 18 talleres.
- Agenda: 109 unitarias + 1 PostgreSQL PASS; frontend Node: 3 PASS.
- Edge: paciente/admin reales, fijado y cuarto rechazado, nueva sesión, antigua fuera
  del feed reciente, seis iniciales, tres columnas, scroll, errores/reintento y móvil PASS.
- Solo Meta está simulado; no se tocó configuración privada ni bases reales.
- Agenda, autenticación, dependencias y lockfile existentes permanecen sin cambios.
- Publicación autorizada exclusivamente a `integracion/facebook-comunidad`; no se fusiona
  a develop. El develop remoto ya avanzó a `8f518b1` desde nuestra base `048fa71`:
  antes de integrar habrá que revisar compatibilidad con los cambios posteriores del equipo.

## Pendientes de operación (no simular como completados)
- [ ] Clienta crea página oficial y organiza propiedad/accesos con la guía.
- [ ] Aplicar migración a su base elegida tras revisión y respaldo habitual.
- [ ] Configurar token/secreto de página; verificar permisos, vigencia y lectura real.
- [ ] Evaluar Require App Secret y controles de despliegue; revisar Vite en tarea separada.

## Actualización con develop · autorizada el 11 nov 2026
- [x] I01. Fetch, árbol limpio y respaldo externo de historial/estado original.
- [x] I02. Integrar develop conservando ambas rutas y paneles, sin perder cambios del equipo.
- [x] I03. Adaptar pruebas propias al login unificado, Actividades y migraciones actuales.
- [x] I04. Validar regresión completa en bases desechables y navegador.
- [x] I05. Comparar alcance, comprobar carpeta original, actualizar memorias y publicar rama.

Merge `1038531` publicado y verificado en `origin/integracion/facebook-comunidad`;
develop `8f518b1` es ancestro del resultado. Develop/main remotos no se modificaron.

Resultado actualizado y criterios de integridad: [INTEGRACION_DEVELOP.md](INTEGRACION_DEVELOP.md).

## Publicación en develop · nueva autorización explícita
- [x] P01. Fetch y comprobación de que develop `8f518b1` es ancestro del resultado.
- [x] P02. Verificar otra vez que agenda y módulos del equipo no tienen diferencias.
- [x] P03. Publicar `bd435e0` en `origin/develop`, sin force ni cambios a main.
- [x] P04. Actualizar memoria e informe para distinguir esta publicación de la revisión inicial.
