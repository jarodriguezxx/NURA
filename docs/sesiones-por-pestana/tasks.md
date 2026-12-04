# Tareas

- [x] Seleccion segura de cookie por contexto en API y demo.
- [x] Contexto por pestana en acceso/restauracion/renovacion/logout.
- [x] Verificar dos cuentas en un navegador, recarga, renovacion, logout, contexto desconocido, CORS y compatibilidad; lint/build/smoke.

Resultado: 5 casos demo y los mismos 5 con PostgreSQL temporal OK; Edge con dos pestañas reales (acceso, tres renovaciones por cuenta, recarga y logout independiente) OK; 8 Node, smoke y lint/build OK. Sin cambios de base ni publicacion.
