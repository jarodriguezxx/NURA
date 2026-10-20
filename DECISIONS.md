# Decisiones de NURA

- Migración solicitada por el usuario el 19 de octubre de 2026: React + JavaScript en frontend; Python + FastAPI, Uvicorn y JWT en backend.
- Conservar el diseño de acceso actual y el dashboard de la demo original.
- Organización por autenticacion, paciente, nutriologo y psicologo en ambos lados.
- Usuario demo público en memoria; PostgreSQL será una integración posterior.
- El producto requiere autenticación; esta demo valida JWT en /perfil y conserva la sesión solo en memoria.
- IA y módulos clínicos pertenecen al alcance futuro; no se conserva el runtime Agent-Native como dependencia de ejecución.
- Trabajar y publicar en develop.
