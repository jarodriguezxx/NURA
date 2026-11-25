# Moderación simple y etiquetas · 19 nov 2026

## Producto final
Dos listas de moderación, «Pendientes por aprobar» y «Otros», con acciones «Aprobar»
y «Quitar». La nutrióloga administra etiquetas y el Foro permite filtrar por ellas.

## Requisitos
1. Unificar rechazados/ocultos/retirados visualmente sin reescribir sus estados ni
   auditorías históricos. Quitar exige motivo privado; aprobar no lo exige.
2. Incluir reportes en «Pendientes por aprobar», agrupados por contenido, con sus motivos y
   snapshots disponibles, sin una tercera lista. «Otros» agrupa los no aprobados.
   Mantener comentarios y paginación; el contador cuenta contenidos, no reportes repetidos.
3. Solo la nutrióloga activa crea, renombra o elimina etiquetas persistentes;
   pacientes, psicóloga y Admin no obtienen nuevos permisos.
4. Conservar las cinco etiquetas iniciales y las publicaciones existentes. Borrar
   una etiqueta la desactiva para publicaciones nuevas, sin borrar contenido.
   Renombrarla actualiza sus referencias; no publica contenido pendiente.
5. Etiqueta opcional. Validar catálogo, nombres de 2–32 caracteres y duplicados
   sin distinguir mayúsculas. Las etiquetas eliminadas en uso siguen buscables.
6. Filtrar en servidor y paginar conservando la etiqueta seleccionada. Cambiar
   filtro reinicia resultados/cursor. No inferir etiquetas de rechazos ajenos
   mediante tarjetas genéricas ni revelar pendientes de otras cuentas.
7. No cambiar Facebook, autenticación, Agenda ni diseño de acceso/dashboard.
8. No iniciar el programa, no publicar Git ni migrar la base local en esta tarea.
   Detener los servicios existentes y el contenedor NURA conservando su volumen.
   Verificar con build/lint y pruebas aisladas, sin servidor de aplicación público.
