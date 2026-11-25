# Comunidad: contraste y espacio · 24 nov 2026

## Resultado esperado
Comunidad oscura usa superficies gris carbón, texto legible y acentos suaves,
sin franjas blancas ni formularios crema. La nutrióloga ve directamente las
publicaciones o controles de moderación, sin banners que resten espacio.

## Requisitos
1. Nutrióloga: Facebook sin banner «Publicaciones de Facebook»; conservar el
   encabezado accesible oculto y no cambiar el encabezado de la paciente.
   La copia local activa ya lo oculta: cubrir expresamente ambos roles en navegador.
2. Quitar el banner visible «Moderación del Foro», sin quitar las bandejas,
   gestión de etiquetas ni nombres accesibles para navegación/lectores de pantalla.
3. Navegación Facebook/Foro/Moderación y Pendientes/Otros con fondo oscuro,
   selección, hover y foco distinguibles; sin texto claro sobre fondo claro.
4. Revisar Facebook, Foro, comentarios, reportes, formularios, etiquetas y avisos.
   En oscuro usar superficies sólidas y texto principal/secundario legible;
   objetivo de contraste 4.5:1 para texto normal y 3:1 para bordes de controles.
   No invertir imágenes ni alterar el tema de otras áreas o las rutas públicas.
5. Mantener estados, acciones, privacidad, permisos, paginación y fijadas.
   Sin cambios en el backend de aplicación, migraciones, datos manuales, Neon,
   despliegue manual; el runner de pruebas añade el nuevo recorrido visual.
   Autorización posterior del 25 nov: subir el ajuste a GitHub/develop, conservando
   los avances remotos y sin tocar main ni intervenir bases/despliegue desde aquí.
6. Verificar claro/oscuro, escritorio/móvil y flujos existentes con datos ficticios
   aislados. Preservar el trabajo sin commit de la instalación local activa.
