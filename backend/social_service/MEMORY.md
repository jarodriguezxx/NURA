# Memoria: servicio social

## Estado actual
- `app/main.py` está vacío; esta carpeta es una estructura inicial, no una API social operativa.
- Muro privado y testimonios conservan sus prototipos locales; Facebook y fijadas sí tienen backend.
- 11 nov 2026: `GET /api/facebook/posts` en la API principal sirve seis por lote con cursor firmado y fijadas antiguas por ID. Este esqueleto no se activa.
- Paciente: Comunidad abre Facebook, después Testimonios y Muro privado. Admin: Comunidad permite fijar/desfijar hasta tres globales persistentes.
- Selección y auditoría en auth_db mediante migración 008/Docker 14; aplicación explícita, no ejecutada contra bases reales.
- Integrado develop `8f518b1`: login unificado y panel Admin con Reseñas + Comunidad. Pasaron 35 pruebas Facebook y 15 de integración (Edge, cursos, diario y reseñas); página/token real pendientes.

## Decisiones tomadas
- Adaptar el prototipo Express a FastAPI y reutilizar el cliente API compartido; no añadir servidor Node, login Facebook ni escritura en la página.
- Mantener credenciales de página únicamente en el `.env` privado del backend; no seguir redirecciones ni devolver errores o paginación de Meta. Ver `docs/FACEBOOK.md`.
- Caché/cuotas por proceso, URLs restringidas y proof opcional; no confundir estos controles con auditoría de NURA. Documentos de trabajo en `docs/comunidad/`.

## Errores a evitar
- No asumir moderación, persistencia ni permisos implementados; no guardar datos personales en memoria o pruebas.
- No importar el CSS global del prototipo ni sustituir el muro privado por contenido público; las imágenes externas implican peticiones desde el navegador.
- No guardar tokens en Git, logs, documentación o variables `VITE_`; renovar el token expirado en Meta.
