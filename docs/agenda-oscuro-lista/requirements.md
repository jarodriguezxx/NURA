# Agenda: contraste oscuro y distribución de la lista

- Corregir contraste de Calendario/Lista en modo oscuro: texto de pestañas, selección, borde y foco distinguibles sobre la superficie del calendario.
- Evitar que el estado de ancho completo comprima los datos de la cita. Distribuir icono y descripción en dos columnas y dejar el estado en una segunda fila completa, conservando las tiras de estado aprobadas.
- Título, fecha/hora y nombre de especialista deben disponer de ancho suficiente, saltar de línea de forma natural y ser legibles en oscuro y claro. Conservar el nombre completo sin truncarlo.
- Mantener filtros, acciones de la fila, estados reales y comportamiento del calendario; sin cambios de API/base de datos.
- Verificar contraste calculado >=4.5 para textos de pestañas/datos/estados, foco visible y ausencia de superposición/desbordamiento en móvil/tableta/escritorio y ambos temas, con citas sintéticas.
