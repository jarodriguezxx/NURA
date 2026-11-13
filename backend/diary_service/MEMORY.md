# Memoria: servicio de diario

## Estado actual
- `app/main.py` está vacío; esta carpeta es una estructura inicial, no una API de diario operativa.
- El diario y el expediente persistentes están implementados en `backend/app` (API principal), no en esta carpeta. El 10 nov 2026 pasó `diary_smoke_test.py` sobre bases temporales, incluidos permisos, CRUD, expediente y resumen con Ollama simulado.

## Decisiones tomadas
- No se ha acordado desarrollar este servicio en la etapa actual de agenda.

## Errores a evitar
- No asumir permisos de acceso ni usar datos personales o clínicos en pruebas.
