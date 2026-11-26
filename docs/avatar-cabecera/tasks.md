# Tareas

- [x] Conectar foto propia autenticada al menú superior con fallback y limpieza de blobs.
- [x] Propagar cambios del editor de paciente y especialista, incluidas sustituciones de foto.
- [x] Verificar estados y navegación con API simulada; lint/build.

Resultado: lint/build PASS. Navegador Edge paciente y nutrióloga a 390/1440 px: foto inicial/iniciales, subida, reemplazo con avatar ya presente, eliminación, navegación entre secciones, recarga, errores de subida/borrado/lectura y revocación del blob anterior PASS. Requests de foto con Bearer, sin tokens en URL. API y fotos sintéticas; no se modificaron cuentas o fotos reales. Sin migraciones.
