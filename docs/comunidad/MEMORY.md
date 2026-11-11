# Memoria: Comunidad y Facebook

## Estado actual
- 11 nov 2026: incorporado develop `8f518b1` en `integracion/facebook-comunidad`; posteriormente el usuario autoriza expresamente publicar el resultado en develop.
- Código `bd435e0` publicado en `origin/develop` por avance fast-forward desde `8f518b1`, sin force ni reescritura. Main y la carpeta original permanecen intactos.
- Comunidad abre Facebook, luego Testimonios y Muro privado; seis iniciales y carga progresiva de seis.
- Admin fija/desfija hasta tres para todos; PostgreSQL guarda selección y auditoría, no contenido ni tokens.
- Añadida migración aditiva 008 y bootstrap Docker 14; aplicar `backend/migrate_facebook.py` explícitamente en la base real.
- Verificación tras integrar: build/lint/smoke PASS; 35 Facebook, 15 integración (Edge, talleres, diario, reseñas), 110 agenda y 3 Node PASS.
- Conservados acceso unificado, Actividades/Cursos/fichas/chat/palabras clave, diario automático y reseñas del equipo.
- La página oficial y su configuración Meta siguen pendientes; no se aplicaron migraciones a datos reales ni se probó Meta real.

## Decisiones tomadas
- Trabajar según `requirements.md` y `tasks.md`; documentar antes de programar.
- Facebook será la vista inicial, después Testimonios y Muro privado, sin eliminar funciones existentes.
- Hasta tres fijadas globales, persistidas en PostgreSQL y modificables únicamente por Admin.
- Seis tarjetas iniciales, tres columnas en escritorio; más publicaciones debajo con carga progresiva.
- No escribir en Facebook ni añadir login con Meta; token y App Secret solo en servidor.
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
