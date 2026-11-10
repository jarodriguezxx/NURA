# Publicaciones de Facebook en Comunidad

Integración de solo lectura del prototipo `HACIENDO PRUEBA FACEBOOK`, adaptada a
FastAPI y al diseño existente de NURA. En el panel de paciente: **Foros →
Publicaciones de Facebook**. El muro privado y los testimonios se conservan.

## Configuración local

Agregar a `backend/.env` (nunca a Git ni al frontend):

```dotenv
FACEBOOK_PAGE_ID=
FACEBOOK_PAGE_ACCESS_TOKEN=
```

Usar el identificador numérico y un token de acceso de página autorizado para
leer sus publicaciones mediante Meta Graph API **v26.0**, como en el prototipo.
La app de Meta, sus permisos, el acceso a la página y la vigencia del token deben
estar configurados en Meta; NURA no obtiene ni renueva ese token. Reiniciar la API
principal después de configurar las variables. No se necesita Express, el puerto
3001, otro frontend ni una nueva base de datos.

`GET /api/facebook/posts` exige una sesión NURA válida y devuelve hasta diez
publicaciones: texto, fecha, imagen y enlace público. El token de página solo
viaja al host fijo de Meta por HTTPS en el encabezado Authorization; no se sigue
ninguna redirección ni se devuelve la paginación del proveedor. Sin configuración
responde 503; ante token rechazado, timeout, error de Meta o respuesta inválida,
502 con un mensaje sin detalles privados. La interfaz diferencia carga, error y
lista vacía, y permite reintentar sin afectar las otras secciones.

Las publicaciones públicas se muestran separadas del muro privado. NURA no
publica en Facebook, no vincula cuentas personales, no sincroniza comentarios ni
envía datos clínicos. Al abrir esta sección el navegador solicita directamente
las imágenes públicas; Meta u otros hosts de imágenes pueden recibir su IP. Los
enlaces externos abren otra pestaña sin compartir el referente.

## Pruebas

Desde `backend`, `.venv/Scripts/python.exe facebook_smoke_test.py` (Windows), o
`.venv/bin/python facebook_smoke_test.py` (Unix). Simula Meta, no utiliza bases de
datos ni credenciales reales. Cubre autenticación, configuración, campos de
salida, límite, URLs, errores y protección del token. Repetir también el smoke
test principal, build, lint y las pruebas de agenda y talleres indicadas en README.

La prueba de navegador está en `frontend/tests/facebook.browser.cjs`; necesita
API y frontend locales, cuentas demo explícitas y `playwright-core` instalado en
un directorio externo al proyecto (ver encabezado del script). Simula únicamente
las respuestas de Facebook; login y perfil se verifican contra FastAPI real.

Para esa prueba, arrancar la API en una terminal dedicada con `AUTH_MODE=demo` y
`FACEBOOK_PAGE_ID=sin-configurar` en el entorno del proceso (no editar el `.env`
real): el último escenario verifica el 503 de configuración sin contactar Meta.
Con frontend y API en sus puertos habituales, desde la raíz en PowerShell:

```powershell
$env:PLAYWRIGHT_MODULE = "C:\ruta\externa\node_modules\playwright-core"
node frontend/tests/facebook.browser.cjs
```

Si se usan otros puertos, configurar `NURA_WEB_URL` y `NURA_API_URL` para el script
y `VITE_API_URL` al arrancar Vite, conservando un `FRONTEND_ORIGIN` coincidente en
FastAPI. La prueba usa el Edge instalado y no instala navegadores ni dependencias
dentro del proyecto.

La comprobación contra una página real depende de disponer de permisos y un
token vigentes; las pruebas simuladas no acreditan esa configuración de Meta.
