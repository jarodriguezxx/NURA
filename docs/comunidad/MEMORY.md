# Memoria: Comunidad y Facebook

## Estado actual
- 25 nov: Comunidad gris carbón en oscuro, texto legible, controles adaptables y Moderación sin banner; Facebook sin banner verificado en ambos roles, encabezado paciente intacto. Build/lint/smoke, 30 Node develop/14 locales y siete Edge conjuntos PASS (claro/oscuro,1440/390). Publicación autorizada sobre develop 8d09b6a; copia activa sincronizada, datos/lógica/main intactos. Sin migraciones/despliegue manual. Ver `contraste-20261124/RESULTADO.md`.
- 24 nov: publicado/verificado `origin/develop` 933ce83 desde 091b7bc, chatbotv2/colores conservados; main/social_done intactos. 024 aplicada solo local con respaldo/restauración/ensayo verificados, datos/secuencias intactos; NURA activo 5173/8000/8001. Build/lint/smoke, 35 Facebook, 28 Node, 166 Agenda, 9 chatbot, 59 API/PostgreSQL y seis Edge PASS. Cierre: prefijos reports/decision evitan claves React repetidas (regresión de consola añadida). Neon/despliegue al compañero; ver `publicacion-develop-20261124/ENTREGA.md`.
- 18 nov: autorizado y publicado/verificado `origin/social_done` en `d0a9a2f`, hijo directo de develop `62da005`. Traslado selectivo en worktree separado; develop/main intactos. Build/lint/smoke, 35 Facebook, 7 Node, 157 Agenda Python y 47 API/PostgreSQL PASS; cinco scripts Edge PASS al repetir timeout de login, sin parches. Instalación activa y documentos/memorias locales preservados; no descartar el trabajo sin commit de esta carpeta.
- 18 nov, ajuste posterior: Foro compacto y menús opacos; tema del navegador centralizado, inmediato en panel y público siempre claro. Aprobar/restaurar sin motivo; 023 aplicada con respaldo restaurado/verificado, registros intactos. Build/lint/smoke, 35 Facebook, 7 Node y 48 integración con cinco scripts Edge PASS. Resultado: `ajustes-visuales-20261118/RESULTADO.md`; sin commit/push.
- 18 nov: Facebook sin banner, nueve/página; Foro con revisión previa, etiqueta opcional y campana interna. 022 **aplicada localmente con autorización**, respaldo/restauración aislada y filas/estados/secuencias intactos (`nura-foro-respaldo-20261118-141722-786769`, temporal externo). Build/lint/smoke, 35 Facebook, 7 Node y 46 integración con cuatro scripts Edge PASS. APIs 5173/8000/8001 sanas; Meta real: cuatro posts. Resultado: `revision-20261118/RESULTADO.md`. Sin commit/push/traslado de `prueba-jaime`.
- Publicación anterior en `origin/develop`: `7c363db`; autorización nueva del 12 nov para publicar Foro/moderación, reanudada el 16 nov tras reinicio del entorno.
- Integrados `f631555` y `9c29332` (Actividades/pagos, agenda 2B, chatbot y PDF) sin reescribir módulos del equipo. Publicado/verificado `282b49c` en `origin/develop` el 16 nov, sin force; main y carpeta original intactos.
- Comunidad paciente abre Facebook y Foro; Testimonios retirado. Nutrióloga tiene Moderación con dos bandejas, etiquetas gestionables y reportes agrupados; sin opciones de ocultar/rechazar/retirar en la interfaz.
- Admin y nutrióloga activa fijan/desfijan hasta tres para todos; PostgreSQL guarda selección/auditoría, nunca tokens.
- Añadida migración aditiva 008 y bootstrap Docker 14. 11 nov 2026: aplicada también a la base local existente (volumen previo sin tablas) junto al resto del esquema necesario, sin borrar el volumen ni tocar `schedule_db`.
- Verificación tras integrar: build/lint/smoke PASS; 35 Facebook, 15 integración (Edge, talleres, diario, reseñas), 110 agenda y 3 Node PASS.
- Conservados acceso unificado, Actividades/Cursos/fichas/chat/palabras clave, diario automático y reseñas del equipo.
- Configuración Meta actualizada por el usuario: token PAGE válido sin vencimiento nominal; acceso a datos con fecha futura, no irrevocable. Lectura real local verificada; página oficial definitiva pendiente.
- 12 nov: Foro persistente común para pacientes y especialistas activas; creación/edición propia, comentarios/apoyos, pseudónimo y paginación. Sin ejemplos ni cifras ficticias. Reportes/moderación reales; reseñas públicas independientes se conservan.
- Migración 016 y bootstrap 19 añaden Foro y actor de auditoría (Admin/Nutrióloga). Aplicada local tras respaldo externo `nura-foro-backup-20261112`, sin tocar agenda; dos roles demo con acentos dañados corregidos.
- Pruebas antes/después PASS: build/lint/smoke, 35 Facebook; base HEAD 15 integración (1 omitida), actual 25 con dos scripts Edge y regresión cursos/diario; 109+1 agenda, 3 Node. Local: Meta real, paciente/nutrióloga, Foro vacío y logout OK.
- Moderación: migradores 008/016/017/022/023/024 por nombre completo. No repetir por arrancar ni asumir que la migración local se aplicó a Neon. Respaldar/verificar cada destino antes de desplegar.
- 16 nov: build/lint/smoke/35 Facebook, 38 integración con tres scripts Edge y regresión 25 cursos/PDF, Actividades/pagos, diario y reseñas PASS. Agenda: 156 Python + 7 Node PASS. Sin migraciones nuevas a la base local durante la publicación.

## Decisiones tomadas
- Trabajar según `requirements.md` y `tasks.md`; documentar antes de programar.
- Facebook sigue inicial. El Foro es común autenticado, no una cohorte ni conversación clínica privada; no enviar contenido a Meta. Operación/alcance: `docs/FORO.md`.
- Hasta tres fijadas globales, persistidas y modificables solo por Admin/nutrióloga activa (nueva autorización del 12 nov). Psicóloga/paciente sin fijación.
- Nueve tarjetas/página, tres columnas en escritorio; fijadas primero y flechas para anteriores/siguientes, sin carga infinita.
- No escribir en Facebook ni añadir login con Meta; token y App Secret solo en servidor.
- Moderación manual versionada con Aprobar (sin motivo)/Quitar (motivo privado); aliases históricos solo por compatibilidad y auditoría. No autoocultar por reportes ni exponer reportantes. Snapshots para ediciones, retiro lógico y retención pendiente sin purga automática.
- Caché/cuotas acotadas por proceso, cursor firmado separado de sesión y proof opcional; no equivalen a auditoría de producción.
- Guía de clienta en `docs/GUIA_FACEBOOK_CLIENTA.md`; operación/token/pruebas en `docs/FACEBOOK.md`.
- Se conservó el historial del equipo al promover la integración verificada a develop con autorización explícita; main sigue fuera del alcance.
- Conflictos resueltos sumando routers Reseñas/Comunidad, panel Admin con ambas secciones y paciente con Actividades + Comunidad.
- Pruebas propias usan esquema de cursos hasta 021, Google sintético para vinculación y Drive simulado. Instalar requirements (incluido fpdf2); no modificar módulos del equipo para recuperar comportamientos antiguos.

## Errores a evitar
- No prometer nueve si Meta no entrega suficientes ni confundir nueve/página con límite total. Cambiar fijadas/actualizar reinicia las páginas.
- Rechazos genéricos deben filtrarse en servidor, incluidos comentarios; motivos solo en avisos del autor. Para otras instalaciones, 022 exige respaldo/autorización; no migrar automáticamente al arrancar.
- No perder fijadas antiguas por limitarse al feed reciente; no duplicarlas al paginar.
- No confiar en botones ocultos como autorización ni almacenar selección solo en el navegador.
- No compartir contraseñas, guardar secretos en documentación ni prometer tokens irrevocables.
- No tocar la agenda, el merge original ni datos reales para ejecutar pruebas.
- No activar Require App Secret en Meta antes de configurar/probar proof; no prometer token irrevocable.
- Para Edge, Vite y fixture deben coincidir en puerto; nunca usar el fixture como API del producto.
- Un timeout no es PASS: repetir con diagnóstico y margen suficiente, comprobar limpieza del contenedor propio; no tocar `NURApostgres`.
