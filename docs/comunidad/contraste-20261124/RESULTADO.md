# Resultado · Comunidad · 25 nov 2026

## Cambios
- Paleta acotada a `.nura-community`: gris carbón sólido en oscuro para navegación,
  tarjetas y formularios; texto principal/secundario legible y acentos lila suaves.
  Las tarjetas de otras áreas y los menús opacos existentes no se modifican.
- Pendientes/Otros ya no fuerza fondo claro; selección, hover, foco, campos,
  opciones, botones, avisos, etiquetas y reportes usan colores de su tema.
- «No aprobado» tiene distintivo neutro, no un verde que sugiera aprobación.
- Retirado el banner de Moderación, conservando título accesible oculto y controles.
- Facebook: en la copia local activa ya no había banner ni para la nutrióloga
  (título oculto de 1 px verificado antes del cambio). Se conserva esa estructura y
  la de la paciente; nueva regresión explícita en ambas sesiones y temas.

## Verificación
- `build`, `lint` y `smoke_test.py` PASS en develop y la instalación activa.
- Node: 30 PASS sobre develop; 14 PASS en la copia activa (sin trasladar otros
  avances remotos ajenos a Comunidad).
- Nuevo recorrido de contraste con PostgreSQL aislado PASS: claro/oscuro,
  1440/390 px, nutrióloga/paciente, Facebook, Pendientes/Otros, formularios,
  etiquetas, reportes, comentarios, foco y ausencia de desbordamiento.
- Muestras de texto >=4.5:1 y borde de campos >=3:1 con estilos calculados;
  también comprobación estática de la paleta oscura. No es auditoría WCAG completa.
- Siete scripts Edge PASS en la repetición conjunta final con código estable.
- Tras integrar develop `8d09b6a`, build/lint/30 Node/smoke repetidos PASS.
  No hubo cambios de aplicación remotos: se conserva el mismo código de los siete recorridos.
- Copia local en lectura PASS: ambos accesos, Facebook sin banner, barra gris,
  Moderación sin banner, Otros con título/formulario/select oscuros, móvil y logout.
  Sin crear, aprobar, retirar ni modificar contenido manual del usuario.

## Incidencias de prueba
- Primera pasada falló mientras había HMR durante una edición; repetida con código estable.
- La nueva prueba detectó un texto secundario claro con contraste 4.49:1: se
  oscureció ligeramente el gris de ese tema, sin bajar el umbral de comprobación.
- La prueba configura el tema antes de recargar el acceso: ThemeProvider lee la
  preferencia al montar, no al modificar localStorage desde un script de prueba.

## Estado y alcance
- Cambio preparado en develop sobre `91897ee` y trasladado solo a los archivos
  afectados de `NURA-facebook-review`; el resto de su trabajo sin commit se conserva.
- Autorización posterior del 25 nov: publicar este ajuste en GitHub/develop.
  Se integra sobre `8d09b6a`, que solo añade documentación de la publicación anterior,
  sin diferencias de código respecto a la base verificada `91897ee`. Se conservan
  sus informes y el historial del equipo; no se repiten migraciones ni se despliega
  manualmente desde aquí. Main y datos de ambas instalaciones quedan intactos.
- NURA local sigue activo en 5173/8000/8001. Capturas solo sintéticas fuera de Git,
  en el temporal privado `nura-contraste-20261124`.
- Se conserva el aviso heredado de bundle >500 kB; no se cambiaron dependencias.
