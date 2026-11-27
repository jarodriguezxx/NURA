# Resultado — 26 noviembre 2026

## Cambios
- Paleta `--ui-*`: carbón tomado de Comunidad, campos oscuros, enlaces lila,
  colores de error/éxito legibles. Se mantienen los colores del modo claro.
- Diario completo adaptado: pasos, campos/opciones, confirmación, historial,
  detalle, filtros y avisos de cambios sin guardar. Culpa con seis botones 0–5,
  atención 1–5 con el mismo componente; hambre/satisfacción conservan sliders.
- Eliminación con confirmación morada principal y conservar secundario; foco
  inicial seguro, reintentos, UUID y valores existentes preservados.
- Perfil/edición/conexiones/contraseña/cierre de cuenta y widgets compartidos
  adaptados; sin cambios de autenticación ni permisos en el código.
- Estados compactos solo en Solicitudes y cambios del paciente: datos completos,
  etiqueta a la derecha en escritorio y centrada debajo en móvil. Cabecera del
  desplegable envuelve su contenido sin desbordar con Inter.
- Títulos de sección conservados; retiradas las frases bajo ellos, el cierre
  informativo de Facebook, dos notas de notificaciones y bloques indicados del
  login. Motivos reales y funciones conservados. Guardado sin «con cariño».
- Inter uniforme; Fraunces se conserva exclusivamente en el nombre de marca.

## Verificación
- `npm --prefix frontend run build` y `run lint`: PASS. Sigue el aviso heredado
  de bundle >500 kB, fuera del alcance.
- `backend/.venv/Scripts/python.exe smoke_test.py`: PASS.
- Facebook simulado: 35/35 PASS.
- Node: 41/42 PASS. El único fallo es el ya existente en
  `calendarioInicio.test.mjs:23`: considera vigente una fecha fija del 25 nov y
  usa el reloj real. No se modificó esta prueba ni la lógica del calendario.
  Las cinco pruebas nuevas de `modoOscuro.test.mjs` pasan.
- `modoOscuro.browser.cjs`: ocho escenarios completos PASS: paciente claro y
  oscuro a 320/390/1440 px, nutrióloga oscura a 390/1440 px. Diario crear/editar,
  error/reintento con igual UUID, culpa 0/5, filtros/estado vacío, detalle/borrado,
  conservar/foco seguro, aviso de cambios sin guardar/Escape; Perfil y formularios,
  Agenda/Lista/cambios y avisos reales/vacíos simulados. Sin excepciones JS ni
  desbordamientos; texto de áreas comprobadas >=4.5:1 e Inter calculada.
- Navegador con API demo real aislada: acceso inválido/válido, perfil protegido,
  cookie/restauración/sección, claro/oscuro, navegación móvil y logout/revocación
  PASS para paciente/nutrióloga. Sin escribir cuentas ni contenido locales.
- Capturas exclusivamente sintéticas y herramientas fuera de Git.

## Entrega y publicación
- La primera entrega se comprobó localmente con interfaz/API/Agenda activos,
  CORS con credenciales y perfil protegido. Configuraciones privadas intactas.
- Solo 029 se aplicó a la instalación local, con autorización explícita,
  respaldo/restauración/ensayo aislado y filas/secuencias verificadas. Esta
  publicación no aplica migraciones ni cambia Neon o los datos de otras bases.
- Autorización posterior para publicar en develop. Integración sobre `7c9c32f`,
  conservando los cuatro commits posteriores a `73899d8`: retiro adicional de
  textos de acceso/registro y adaptación previa del formulario del Diario.
- Formulario unificado en `diary.css` y paleta compartida; se conserva el progreso
  oscuro legible. La hoja previa permanece en el historial/árbol remoto, sin
  importarla para evitar que dos paletas compitan en el mismo formulario.
- Solo código de interfaz, pruebas, requisitos/tareas y esta memoria de entrega.
  Sin `.env`, respaldos, capturas, builds, datos personales ni documentos locales
  de preparación. Sin tocar main ni ejecutar despliegue manual de Vercel.
- Las pruebas visuales interceptan la API: no certifican migraciones ni
  integraciones Google/Drive. Los cambios del despliegue automático, si existe,
  deben verificarse por separado; este informe no acredita publicación HTTPS.

## Repetir prueba visual
Con Vite local activo, instalar Playwright Core en una carpeta externa y definir
`PLAYWRIGHT_MODULE` con su ruta; opcionalmente `EVIDENCE_DIR` para capturas privadas.
Ejecutar `node frontend/tests/modoOscuro.browser.cjs`. La API es interceptada en
el navegador y no recibe escrituras reales; no necesita cuentas ni una base.
