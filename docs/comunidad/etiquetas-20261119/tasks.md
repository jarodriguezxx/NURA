# Tareas derivadas de requirements.md

- [x] R1–R2: API/bandejas agrupadas y acciones simples, conservando auditoría.
- [x] R3–R5: migración repetible/bootstrap, catálogo y permisos de etiquetas.
- [x] R4–R6: administración en Moderación, selector dinámico y filtro del Foro.
- [x] R1–R7: pruebas aisladas de permisos, estados, privacidad y paginación;
  build/lint y regresión existente sin iniciar Vite/Uvicorn.
- [x] R8: resultados/migración pendiente y memorias actualizados. Docker ya estaba
  apagado al retomar y se conserva así, sin borrar datos. No commit/push.

Resultado: 59 API/PostgreSQL PASS + navegador omitido; 35 Facebook, 12 Node,
build/lint y smoke auth en memoria PASS. Detalles y timeout inicial en RESULTADO.md.
No se aplica 024 a la base local ni se ejecutan scripts de navegador.
