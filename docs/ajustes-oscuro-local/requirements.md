# Ajustes de interfaz y modo oscuro local

## Producto final
Una interfaz legible y uniforme: Diario y Perfil con superficies carbón similares
a Facebook/Foro en oscuro, texto claro, enlaces lila y tipografía Inter. Mantener
el modo claro, los títulos de sección, los datos y los flujos existentes.

## Requisitos
- R1: adaptar formulario completo del Diario, pasos, campos, opciones, escalas,
  confirmación de guardado, historial, detalle, filtros y confirmación de borrado.
- R2: sustituir solo el slider de culpa por botones 0–5; conservar valores,
  validaciones, edición, reintentos y restantes escalas. Selección accesible.
- R3: eliminar «con cariño»; confirmar borrado con acción morada principal y
  «Conservar registro» secundaria, sin relleno morado ni cambio de foco seguro.
- R4: adaptar Perfil y sus componentes compartidos, incluidos conexiones,
  contraseña, preferencias, edición y confirmaciones, sin cambios de permisos.
- R5: corregir morados ilegibles en Agenda y enlaces de retorno; cubrir estados
  activo/inactivo, hover, foco y controles nativos. Texto normal >=4.5:1.
- R6: en Solicitudes y cambios del paciente, etiqueta de estado compacta con
  texto centrado, datos completos a la izquierda; en móvil debajo/centrada si
  falta espacio. No reducir globalmente otras etiquetas ni cambiar estados.
- R7: retirar solo las frases bajo títulos de sección de todos los paneles;
  conservar títulos y acciones. Retirar aviso inferior de Facebook y las dos
  notas de notificaciones (privacidad explicativa y ausencia de avisos), no los
  motivos reales. En login quitar la promesa con icono, principios y eyebrow
  «Tu espacio, siempre contigo»; conservar marca, decoración y autenticación.
- R8: Inter en la interfaz en ambos temas; marca conserva Fraunces. Conservar
  jerarquía mediante tamaños/pesos y comprobar distribución en móvil/escritorio.
- R9: entrega inicial local, `.env` intactos y sin siembras reales. Excepción
  autorizada durante esa entrega: solo 029 local tras respaldo/restauración/ensayo
  verificados. Publicación posterior autorizada en develop: únicamente interfaz,
  pruebas y documentación, sin secretos, datos ni migraciones/despliegue manual.
  Conservar los commits remotos nuevos y probar la integración antes de publicar.

## Verificación
Build/lint y smoke de backend; pruebas de contratos y navegador a 320/390/1440 px,
claro/oscuro: diario (crear/editar/error/filtros/borrar), Perfil, Agenda, avisos,
limpieza de textos, tipografía, contraste, teclado y ausencia de desbordamiento.
