# Requisitos: tarjetas de calendario y citas en tema oscuro

## Resultado
En tema oscuro, las superficies blancas o claras de calendarios, citas y tarjetas de Agenda deben usar un gris oscuro coherente con las tarjetas del Diario.

## Alcance
- Aplicar el cambio solo al tema oscuro, sin alterar el tema claro.
- Incluir Agenda de paciente y profesional, calendarios compartidos de Inicio y sus tarjetas/filas de detalle.
- Mantener colores distintivos de citas, sesiones, pendientes, selección y estados; no cambiar datos ni comportamiento.
- Preservar legibilidad de textos y controles.

## Verificación
- Ejecutar build y lint del frontend.
- Revisar que las superficies oscuras afectadas tengan fondo gris y que el modo claro siga igual.
