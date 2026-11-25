# Entrega a quien administra producción

## Código
- Commit principal publicado y verificado en `origin/develop`: `933ce83`.
- Base inicial `53ad24e`; antes del push se incorporó el nuevo develop
  `091b7bc5fca57ef3f7f458775e66f3778a3f4d3b`, conservando chatbotv2 y colores del calendario.
- Incluye los ajustes sociales anteriores y los nuevos: Facebook nueve/página sin
  banner, tema/menús, revisión previa y avisos privados, dos bandejas, Aprobar/Quitar,
  catálogo administrable y búsqueda por etiqueta.
- Se conservan los avances recientes de calendarios, autenticación, Agenda, notas,
  cursos y despliegue. Conflictos resueltos solo en Facebook (sin banner por acuerdo)
  y un import del dashboard paciente, sin reemplazar sus calendarios.

## Antes del despliegue
El usuario solicita subir el código a GitHub para que su compañero lo descargue y
gestione la publicación. **Neon no fue consultado ni migrado en esta tarea**: no hay
credenciales de producción disponibles en esta computadora. No asumir que la
migración local significa que producción ya está lista.

La documentación de internet indica que develop puede disparar publicación automática
en Vercel. El responsable debe coordinar ese despliegue con el esquema de producción;
no servir esta versión del Foro con el esquema anterior ni restaurar Docker sobre Neon.

1. Revisar el destino auth_db de producción y hacer un respaldo completo privado.
   Verificar una restauración aislada antes de aplicar cambios; conservar los datos
   nuevos de Neon, que no son los del Docker local.
2. Revisar/aplicar las migraciones siguientes por **nombre completo** (los prefijos
   numéricos se comparten con migraciones de otras funciones):
   - `backend/migrations/022_foro_revision_previa.sql`
   - `backend/migrations/023_foro_motivo_opcional.sql`
   - `backend/migrations/024_foro_etiquetas.sql`
3. Las bases existentes con Foro/moderación ya tienen 008/016/017. El comando
   explícito `python migrate_moderacion.py`, desde backend con su entorno privado
   correctamente configurado, prepara 008/016/017/022/023/024. No usar glob de todos
   los SQL ni inicializar/borrar el volumen. Ver `docs/FORO.md`.
4. Comparar filas, estados, auditoría/fijadas y secuencias previas. Desplegar y
   comprobar paciente/nutrióloga, privacidad, aprobación, etiquetas y filtros.
   No subir credenciales, dumps ni información de pacientes a Git.

## Verificación de esta entrega
- Build/lint/smoke y 35 Facebook PASS; 28 Node PASS; Agenda Python 166 PASS.
- Tras incorporar 091b7bc se repitieron build/lint/smoke y 28 Node; también
  9 casos de chatbot en PostgreSQL aislado, sin Gemini ni datos reales.
- 59 API/PostgreSQL PASS; los seis scripts Edge PASS en repetición completa del
  caso de navegador. El primer navegador falló por una expectativa antigua del
  test: suponía bandeja global vacía al resolver un reporte. Ahora comprueba que
  salga ese contenido y se resuelvan sus reportes, sin descartar otros pendientes.
  Solo se corrigió la prueba, no se cambió la aplicación para ocultar el resultado.
- En la repetición tras rebase se detectó otra carrera del test: coincidía el
  texto del textarea antes de finalizar el POST del comentario. Se espera ahora
  la respuesta 201 y el listitem real antes de aprobar, sin cambiar el producto.
- Cierre posterior: el log de Vite reveló claves React repetidas entre el detalle
  de reportes y el formulario de decisión. Se separan con prefijos reports/decision
  y la regresión de moderación verifica que no aparezca ese error de consola.
  No cambia datos, permisos ni decisiones. Build/lint, 28 Node y los seis scripts
  Edge PASS después de la corrección, sin avisos de claves repetidas.
- El fixture incorpora también los esquemas recientes del remoto necesarios para
  cursos/calendarios, sin tocar esas funciones de la aplicación.
- Instalación original local activa en 5173/8000/8001 con Docker. 024 aplicada tras
  dump/restauración/ensayo aislados verificados; registros y secuencias previos intactos.
- Comprobación local de navegador en lectura: login inválido/válido, Foro/filtro,
  dos bandejas, catálogo y logout PASS. Sin sembrar ni modificar contenido local.
- Respaldos/configuración y documentos operativos anteriores permanecen privados.
  `main` y `social_done` quedan fuera del push; sin despliegue manual desde aquí.
