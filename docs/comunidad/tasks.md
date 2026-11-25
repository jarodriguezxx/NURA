# Tareas de implementación

Basadas en `requirements.md`. Marcar solo lo comprobado; registrar bloqueos reales.

## Moderación simple y etiquetas · retomado 24 nov 2026
Seguimiento vigente: [etiquetas-20261119/tasks.md](etiquetas-20261119/tasks.md),
resultado y límites: [etiquetas-20261119/RESULTADO.md](etiquetas-20261119/RESULTADO.md).
Autorización posterior: 024 aplicada con respaldo/restauración verificados y programa
local activo. Publicación a develop y entrega al compañero en `publicacion-develop-20261124/`.

## Revisión previa y paginación · 18 nov 2026
Seguimiento actual en [revision-20261118/tasks.md](revision-20261118/tasks.md).
Los apartados siguientes registran entregas históricas, no el comportamiento vigente.

Ajuste posterior de presentación/tema y motivos opcionales:
[ajustes-visuales-20261118/tasks.md](ajustes-visuales-20261118/tasks.md).

## Publicación de Foro/moderación en develop · 12 nov 2026
- [x] G01. Autorización, fetch y revisión de avance remoto `f631555`.
- [x] G02. Respaldo externo y commit de cambios propios sin secretos/generados (`192f954`).
- [x] G03. Integrar Actividades/pagos, agenda, chatbot y PDF sin perder Foro/moderación (`9c29332`).
- [x] G04. Verificar build/lint/smoke, PostgreSQL aislado y navegador.
- [x] G05. Publicar por avance normal en develop, comprobar remoto y actualizar memoria.

Reanudación 16 nov: conflictos con `f631555` resueltos; build/lint/smoke/35 Facebook
PASS. La integración PostgreSQL/navegador agotó el tiempo y no se cuenta como PASS.
Nuevo remoto `9c29332`: integrar agenda/chatbot/PDF antes de la validación final.

Resultado final 16 nov: build/lint/smoke y 35 Facebook PASS; 38 integración PostgreSQL
con tres scripts Edge, 25 cursos (incluido PDF), Actividades/pagos, diario y reseñas PASS.
Agenda: 156 Python (PostgreSQL aislado incluido) y 7 Node PASS. Módulos del equipo
idénticos al remoto; solo se adaptaron dashboards/routers y pruebas propias.
Instalado `fpdf2` ya requerido por el remoto; prueba de cursos con cliente Google
sintético y Drive simulado, independiente de credenciales locales. No se aplicaron
migraciones ni se modificaron datos locales. Avisos previos de bundle y Starlette continúan.

Publicado y verificado `282b49c` en `origin/develop` el 16 nov, por avance normal desde
`9c29332`, sin force ni cambios a main. Este registro se publica como seguimiento documental.

## Moderación real y retirada de Testimonios · 12 nov 2026
- [x] M01. Revisar estado y documentar alcance aprobado.
- [x] M02. Baseline build/lint/smoke/35 Facebook y 25 integración (1 navegador omitido).
- [x] M03. Migración aditiva de estados, reportes y auditoría con bootstrap equivalente.
- [x] M04. API de reportes/moderación y bloqueo de todas las rutas de contenido oculto.
- [x] M05. UI Reportar, moderación real de nutrióloga y eliminación de Testimonios.
- [x] M06. Pruebas PostgreSQL/navegador y regresión de Facebook/cursos/diario.
- [x] M07. Respaldo/migración local, reinicio, comprobación final y memorias.

Resultado M: build/lint/smoke, 35 Facebook y 37 integración PostgreSQL con tres scripts
Edge PASS. Verificados permisos, snapshots, duplicados, versiones/concurrencia, rate limit,
persistencia entre procesos, restauración y bloqueo de rutas alternativas. Regresión
de cursos/diario/reseñas incluida. Se corrigió el etiquetado accesible del motivo tras
detectar que un label envolvente cambiaba su nombre al escribir.
Migración 017/Docker 20 aplicada localmente tras respaldo externo
`nura-moderacion-backup-20261112`; huellas de agenda y contenido/fijadas coinciden.
API reiniciada y navegación local paciente/nutrióloga/psicóloga sin errores JS;
Admin no modera. Meta real devuelve tres publicaciones. Sin datos de prueba locales.
Retención de reportes/texto reportado/auditoría pendiente de acordar antes de producción;
no hay purga física automática. No se publican cambios Git.

## Foro persistente y fijación por nutrióloga · 12 nov 2026
- [x] F01. Revisar implementación y documentar requisitos aprobados.
- [x] F02. Base previa: build/lint, smoke principal y 35 pruebas Facebook PASS.
- [x] F03. Migración aditiva Foro/auditoría y comando explícito con bootstrap nuevo.
- [x] F04. API autenticada: publicaciones, edición propia, comentarios y apoyos persistentes.
- [x] F05. UI Foro sin ejemplos, carga/error/paginación, autoría por servidor.
- [x] F06. Permisos Admin/nutrióloga activa y Facebook en panel profesional.
- [x] F07. Pruebas posteriores unitarias, PostgreSQL aislado y navegador.
- [x] F08. Respaldo/migración local, arranque, lectura real Meta y memorias.

Resultado F: base HEAD aislada 15 integración (1 navegador omitido); posterior 25 con
dos scripts Edge PASS, incluyendo Foro persistente, autoría, paginación, apoyos
concurrentes, permisos/actividad y equivalencia bootstrap/migración. Build/lint/smoke,
35 Facebook, 109+1 agenda y 3 Node PASS. Docker se inició sin recrear volumen.
Respaldo local externo `nura-foro-backup-20261112`; agenda idéntica por huella.
Local: Meta real respondió con tres publicaciones; Foro queda vacío sin datos de prueba.
Corregidos únicamente los roles con acentos dañados de las dos cuentas demo profesionales.
Frontend 5173/API 8000/agenda 8001 activos; no se inicia worker ni se llama a Google.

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
