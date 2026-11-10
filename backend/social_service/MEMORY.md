# Memoria: servicio social

## Estado actual
- `app/main.py` está vacío; esta carpeta es una estructura inicial, no una API social operativa.
- La comunidad descrita en el frontend es un prototipo local.
- 10 nov 2026: la API principal sirve `GET /api/facebook/posts` desde `app/modules/comunidad`, con sesión NURA y hasta diez publicaciones públicas de la página configurada. No se activa este esqueleto de microservicio.
- En paciente, `Foros → Publicaciones de Facebook` es independiente del muro y testimonios existentes. Hay carga, error, reintento y lista vacía.
- Pasaron 14 pruebas Python sin Meta real y escenarios de navegador en Edge (escritorio/móvil). La consulta real detectó token expirado (Meta 190/463).

## Decisiones tomadas
- Adaptar el prototipo Express a FastAPI y reutilizar el cliente API compartido; no añadir servidor Node, login Facebook ni escritura en la página.
- Mantener credenciales de página únicamente en el `.env` privado del backend; no seguir redirecciones ni devolver errores o paginación de Meta. Ver `docs/FACEBOOK.md`.

## Errores a evitar
- No asumir moderación, persistencia ni permisos implementados; no guardar datos personales en memoria o pruebas.
- No importar el CSS global del prototipo ni sustituir el muro privado por contenido público; las imágenes externas implican peticiones desde el navegador.
- No guardar tokens en Git, logs, documentación o variables `VITE_`; renovar el token expirado en Meta.
