# Memoria: Comunidad y Facebook

## Estado actual
- 11 nov 2026: incorporado develop `8f518b1` en `integracion/facebook-comunidad`; posteriormente el usuario autoriza expresamente publicar el resultado en develop.
- Código `bd435e0` publicado en `origin/develop` por avance fast-forward desde `8f518b1`, sin force ni reescritura. Main y la carpeta original permanecen intactos.
- Comunidad paciente abre Facebook y Foro; Testimonios retirado. Nutrióloga tiene además Moderación. Seis iniciales y carga progresiva de seis en Facebook.
- Admin y nutrióloga activa fijan/desfijan hasta tres para todos; PostgreSQL guarda selección/auditoría, nunca tokens.
- Añadida migración aditiva 008 y bootstrap Docker 14. 11 nov 2026: aplicada también a la base local existente (volumen previo sin tablas) junto al resto del esquema necesario, sin borrar el volumen ni tocar `schedule_db`.
- Verificación tras integrar: build/lint/smoke PASS; 35 Facebook, 15 integración (Edge, talleres, diario, reseñas), 110 agenda y 3 Node PASS.
- Conservados acceso unificado, Actividades/Cursos/fichas/chat/palabras clave, diario automático y reseñas del equipo.
- Configuración Meta actualizada por el usuario: token PAGE válido sin vencimiento nominal; acceso a datos con fecha futura, no irrevocable. Lectura real local verificada; página oficial definitiva pendiente.
- 12 nov: Foro persistente común para pacientes y especialistas activas; creación/edición propia, comentarios/apoyos, pseudónimo y paginación. Sin ejemplos ni cifras ficticias. Reportes/moderación reales; reseñas públicas independientes se conservan.
- Migración 016 y bootstrap 19 añaden Foro y actor de auditoría (Admin/Nutrióloga). Aplicada local tras respaldo externo `nura-foro-backup-20261112`, sin tocar agenda; dos roles demo con acentos dañados corregidos.
- Pruebas antes/después PASS: build/lint/smoke, 35 Facebook; base HEAD 15 integración (1 omitida), actual 25 con dos scripts Edge y regresión cursos/diario; 109+1 agenda, 3 Node. Local: Meta real, paciente/nutrióloga, Foro vacío y logout OK.
- Moderación: migración 017/Docker 20 aplicada local con respaldo externo `nura-moderacion-backup-20261112`; conserva agenda/contenido/fijadas por huella. `migrate_moderacion.py` y `migrate_foro.py` aplican el mismo plan explícito 008/016/017.
- Última verificación: baseline 25 integración (1 omitida), posterior 37 con tres scripts Edge + build/lint/smoke/35 Facebook PASS. Local: Meta real, permisos moderación (solo nutrióloga), pestañas y logout de paciente/nutrióloga/psicóloga OK.

## Decisiones tomadas
- Trabajar según `requirements.md` y `tasks.md`; documentar antes de programar.
- Facebook sigue inicial. El Foro es común autenticado, no una cohorte ni conversación clínica privada; no enviar contenido a Meta. Operación/alcance: `docs/FORO.md`.
- Hasta tres fijadas globales, persistidas y modificables solo por Admin/nutrióloga activa (nueva autorización del 12 nov). Psicóloga/paciente sin fijación.
- Seis tarjetas iniciales, tres columnas en escritorio; más publicaciones debajo con carga progresiva.
- No escribir en Facebook ni añadir login con Meta; token y App Secret solo en servidor.
- Moderar manualmente con mantener/ocultar/restaurar/retirar, motivo y versión. No autoocultar por reportes ni exponer reportantes. Snapshots para ediciones, retiro lógico y retención pendiente sin purga física automática.
- Caché/cuotas acotadas por proceso, cursor firmado separado de sesión y proof opcional; no equivalen a auditoría de producción.
- Guía de clienta en `docs/GUIA_FACEBOOK_CLIENTA.md`; operación/token/pruebas en `docs/FACEBOOK.md`.
- Se conservó el historial del equipo al promover la integración verificada a develop con autorización explícita; main sigue fuera del alcance.
- Conflictos resueltos sumando routers Reseñas/Comunidad, panel Admin con ambas secciones y paciente con Actividades + Comunidad.
- Pruebas propias adaptadas al login unificado y esquema 011–015; no modificar módulos del equipo para recuperar comportamientos antiguos.

## Errores a evitar
- No confundir seis iniciales con seis como límite total ni prometer seis si no hay suficientes.
- No perder fijadas antiguas por limitarse al feed reciente; no duplicarlas al paginar.
- No confiar en botones ocultos como autorización ni almacenar selección solo en el navegador.
- No compartir contraseñas, guardar secretos en documentación ni prometer tokens irrevocables.
- No tocar la agenda, el merge original ni datos reales para ejecutar pruebas.
- No activar Require App Secret en Meta antes de configurar/probar proof; no prometer token irrevocable.
- Para Edge, Vite y fixture deben coincidir en puerto; nunca usar el fixture como API del producto.
