# Comunidad: revisión previa y paginación

## Producto acordado
Al abrir Comunidad se ve Facebook sin el banner «Publicaciones de Facebook»:
hasta nueve tarjetas, tres columnas en escritorio, con las tres fijadas primero
y después las recientes. Flechas Anterior/Siguiente sustituyen el scroll infinito.
No se rellenan huecos con contenido inventado cuando Meta entrega menos tarjetas.

## Requisitos
- R1: páginas de nueve, navegación hacia atrás sin duplicados, estados de carga/error,
  reinicio seguro al actualizar/cambiar fijadas y adaptación móvil/accesibilidad.
- R2: nuevas publicaciones y comentarios nacen Pendiente; solo autor y nutrióloga
  activa pueden leerlos. Nadie puede interactuar con una publicación sin aprobar.
- R3: la nutrióloga aprueba o rechaza con motivo y control de versión. El rechazo
  deja a terceros únicamente una tarjeta «Publicación no disponible» (o «Comentario
  no disponible»), sin texto, autor, fechas, etiqueta, motivos ni interacciones.
- R4: editar una publicación la devuelve a revisión. No se añade edición de comentarios.
- R5: etiqueta opcional; las cinco opciones actuales siguen disponibles.
- R6: campana interna con contador y bandeja de revisión para nutrióloga; aviso de
  rechazo persistente y privado para el autor, con motivo y opción de marcar leído.
  Consulta periódica y al volver a la ventana; no correo, push ni promesa de tiempo real.
- R7: conservar publicaciones/comentarios y estados existentes, fijadas, reportes y
  auditoría. Solo nutrióloga activa modera; Admin y psicóloga no adquieren permisos.
- R8: filtrar en servidor, también rutas indirectas; decisiones y notificaciones
  atómicas. No exponer identificadores de usuarios, tokens ni motivos a terceros.
- R9: probar exclusivamente con datos sintéticos aislados. Preparar migración aditiva
  y bootstrap equivalente; no aplicar a la base local sin respaldo y autorización.

## Fuera de alcance
Agenda, Google/Drive/Meet, cambios en Facebook, sanciones de cuenta, IA, publicación
en Git y traslado de `prueba-jaime`. Se conservan documentos y memorias locales previos.
