# Tareas derivadas de requirements.md

- [x] T1 (R1): quitar banner y sustituir carga progresiva por páginas de nueve.
- [x] T2 (R2–R5, R7–R9): migración, estados/etiquetas, lectura segura y cola de revisión.
- [x] T3 (R3, R6, R8): decisiones con motivo, notificaciones privadas y contadores.
- [x] T4 (R2–R6): adaptar Foro, Moderación y campana sin rehacer el dashboard.
- [x] T5 (R1–R9): pruebas HTTP/PostgreSQL/navegador, build, lint y smoke.
- [x] T6 (R7, R9): documentar resultado, límites y memorias; no migrar la base local.

## Operación autorizada después de T1–T6 · 18 nov
- [x] Respaldo de auth_db y restauración aislada verificada por huellas/secuencias.
- [x] Aplicar solo 022 a auth_db local, conservando filas/estados/fijadas/secuencias.
- [x] Frontend 5173/API 8000/Agenda 8001 y PostgreSQL sanos; Foro/avisos/permisos y
  Facebook real comprobados por lectura, sin sembrar ni modificar publicaciones.
