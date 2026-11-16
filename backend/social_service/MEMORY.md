# Memoria: servicio social

## Estado actual
- 16 nov: convivencia con develop `9c29332` verificada: 38 integración con tres scripts Edge, cursos/PDF, Actividades/pagos y diario/reseñas PASS; módulos del equipo conservados, sin migraciones locales durante publicación.
- `app/main.py` está vacío; esta carpeta es una estructura inicial, no una API social operativa.
- Foro, Facebook, fijadas y moderación tienen backend en la API principal; Testimonios retirado. Reseñas públicas independientes conservadas.
- 11 nov 2026: `GET /api/facebook/posts` en la API principal sirve seis por lote con cursor firmado y fijadas antiguas por ID. Este esqueleto no se activa.
- Paciente: Comunidad abre Facebook y Foro. Admin/nutrióloga activa fijan hasta tres globales; solo nutrióloga activa modera reportes reales. Psicóloga participa sin moderar.
- Migración 008/Docker 14 para fijadas; 016/Docker 19 añade Foro y actor de auditoría. Aplicada a la demo local el 12 nov tras respaldo, agenda intacta.
- Integrado develop `8f518b1`: login unificado y Admin conserva Reseñas. 12 nov: 35 Facebook y 25 integración con Edge/cursos/diario PASS; lectura Meta real local OK.
- Moderación 017/Docker 20 aplicada local con respaldo externo; 37 integración con tres scripts Edge, build/lint/smoke/35 Facebook PASS. Estado/snapshots/auditoría persistentes; sin purga física automática ni cambios Meta.

## Decisiones tomadas
- Adaptar el prototipo Express a FastAPI y reutilizar el cliente API compartido; no añadir servidor Node, login Facebook ni escritura en la página.
- Mantener credenciales de página únicamente en el `.env` privado del backend; no seguir redirecciones ni devolver errores o paginación de Meta. Ver `docs/FACEBOOK.md`.
- Caché/cuotas por proceso, URLs restringidas y proof opcional; no confundir estos controles con auditoría de NURA. Documentos de trabajo en `docs/comunidad/`.

## Errores a evitar
- No asumir moderación, persistencia ni permisos implementados; no guardar datos personales en memoria o pruebas.
- No importar el CSS global del prototipo ni sustituir el muro privado por contenido público; las imágenes externas implican peticiones desde el navegador.
- No guardar tokens en Git, logs, documentación o variables `VITE_`; renovar el token expirado en Meta.
