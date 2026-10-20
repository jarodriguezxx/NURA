# Módulo de nutriologo — servidor

Espacio reservado para la lógica de este perfil. Aún no hay operaciones específicas implementadas.

- services/: reglas de negocio.
- repositories/: acceso a datos.
- schemas/: validación de entradas.

Crear esas subcarpetas cuando exista código. Las operaciones se exponen mediante actions/ y delegan en este módulo. Mantener las comprobaciones de acceso en el servidor; una carpeta por perfil no concede permisos. Compartir el cliente de base de datos de server/db.ts.
