# Facebook en Comunidad: operación e integración

Paciente: **Comunidad → Facebook**, después **Foro** (Testimonios retirado). Admin y nutrióloga
activa: **Comunidad**, con fijado/desfijado de hasta tres tarjetas. No modifica Facebook.
Desde el 12 nov 2026 aplicar también `migrate_moderacion.py` para actualizar auditoría,
Foro y moderación persistentes (008/016/017). Audiencia y API en [FORO.md](FORO.md).
Se conserva el login unificado de develop: Admin usa el mismo formulario de acceso,
sin botón separado, y mantiene la sección Reseñas junto a Comunidad. El paciente
conserva Actividades con Cursos, Talleres y Eventos. Integridad y pruebas del merge
en [comunidad/INTEGRACION_DEVELOP.md](comunidad/INTEGRACION_DEVELOP.md).
Las fijadas se guardan globalmente en PostgreSQL; se consultan por ID aunque ya
no estén entre las publicaciones recientes. Se muestran hasta nueve por página (tres
columnas y tres filas en escritorio), sin el banner superior. Las flechas Anterior y
Siguiente sustituyen la carga infinita; volver a páginas ya vistas reutiliza su contenido
en memoria durante esa visita. Al actualizar o cambiar fijadas se vuelve a la primera.
Si Meta no tiene nueve publicaciones accesibles se muestran solo las disponibles.

Para la reunión sin términos técnicos: [Guía para la clienta](GUIA_FACEBOOK_CLIENTA.md).
Producto acordado, tareas y memoria: [comunidad/requirements.md](comunidad/requirements.md),
[comunidad/tasks.md](comunidad/tasks.md), [comunidad/MEMORY.md](comunidad/MEMORY.md).

## 1. Preparar la base existente (comando explícito)

Desde `backend`, con la configuración PostgreSQL privada habitual:

```powershell
.venv/Scripts/python.exe migrate_facebook.py
```

Aplica únicamente `migrations/008_comunidad_facebook.sql` en `DB_NAME` (normalmente
`auth_db`). Es aditiva y repetible: crea `facebook_fijada` y `facebook_fijada_evento`;
no elimina cuentas, publicaciones ni selección existente. No guarda token ni imágenes.
Requiere el esquema actual de autenticación y sus cuentas administrativas existentes;
no crea una administradora ni inventa acceso en modo demo. En volúmenes Docker nuevos,
`docker-init/14-comunidad-facebook.sql` crea las mismas tablas. **Nunca borrar un volumen
para aplicar esta actualización.** El programa no migra una base real automáticamente.

## 2. Configuración privada de Meta

En `backend/.env`, nunca en Git ni en variables `VITE_`:

```dotenv
FACEBOOK_PAGE_ID=
FACEBOOK_PAGE_ACCESS_TOKEN=
FACEBOOK_APP_SECRET=
```

El secreto es opcional en la aplicación: si está configurado, cada consulta lleva
`appsecret_proof` (HMAC-SHA256). Después de comprobarlo, se puede activar **Require
App Secret** en Meta, revisando también otras integraciones de esa misma aplicación.
Sin ese ajuste de Meta, añadir proof no impide por sí solo el uso externo del token.
Reiniciar FastAPI después de cambiar la configuración. No añadir Express ni otro backend.

Solicitar los mínimos permisos para esta página: `pages_read_engagement` para contenido
de la página y `pages_show_list` para descubrirla durante la autorización. No pedir
`pages_manage_posts`, publicidad o mensajes para fijar tarjetas en NURA. Verificar tareas,
tipo de aplicación, modo de acceso y requisitos de revisión con Meta; no asumir que una
aplicación de desarrollo sirve a cualquier cuenta externa.

## 3. Obtener un token de página de larga duración

Este procedimiento lo prepara el desarrollador con autorización de la propietaria;
no requiere compartir la contraseña de Facebook ni copiar secretos al chat.

1. Crear/configurar la aplicación oficial de Meta bajo el control del negocio y
   autorizar los permisos mínimos con una persona que tenga acceso a la página.
2. Obtener un **token de usuario válido**. Si expiró (190/463), volver a autorizar:
   no se puede extender uno ya expirado.
3. Desde un entorno privado del servidor, intercambiarlo en `/oauth/access_token`
   usando `grant_type=fb_exchange_token`, App ID y App Secret. El resultado es un
   **token de usuario de larga duración**, normalmente de unos 60 días.
4. Con ese resultado consultar `/me/accounts` y seleccionar el `access_token` de la
   página correcta. **Ese token de página**, no el de usuario, es el que usa NURA.
5. Verificarlo exclusivamente en la herramienta oficial de Meta o mediante
   `/debug_token` desde el servidor: tipo, `is_valid`, aplicación, página, permisos,
   `expires_at` y `data_access_expires_at` si aparece. No imprimir su valor, URLs de
   intercambio ni respuestas completas con credenciales en logs/historiales.
6. Guardar únicamente el token final y el secreto necesarios en la configuración
   privada, comprobar la lectura real y retirar archivos/tokens temporales.

Meta documenta tokens de página derivados de usuario de larga duración **sin fecha
de vencimiento**, sujetos a invalidación por cambios de autorización/acceso y eventos
de seguridad. «Sin vencimiento» no significa irrevocable ni libre de mantenimiento.

**Alternativa empresarial:** evaluar un usuario del sistema con acceso limitado al
activo de página si negocio/aplicación cumplen los requisitos. No asumir que siempre
está disponible la modalidad sin vencimiento: Meta recomienda tokens renovables y
algunos negocios están obligados a usarlos. Para los tokens de sistema renovables,
planificar renovación antes de expirar, despliegue del nuevo y revocación del anterior.
NURA no automatiza ese proceso ni obtiene acceso por crear solamente la página.

## 4. Contrato HTTP

- `GET /api/facebook/posts?cursor=...`: sesión NURA; devuelve
  `{posts: [{id, message, created_time, permalink_url, full_picture, pinned}], next_cursor}`.
  Primera página con fijadas disponibles en posición 1–3; demás contenido en orden de
   Meta, excluyendo fijadas. Cada petición devuelve como máximo nueve elementos.
- `GET /api/facebook/pins`: Admin o nutrióloga activa; lista `{post_id, posicion}`.
- `POST /api/facebook/pins/{post_id}` y `DELETE ...`: Admin o nutrióloga activa, idempotentes. El
  servidor comprueba cuenta/actividad, ID/página y consulta `from.id` al fijar. El límite se garantiza
  con transacción, bloqueo por página y posiciones 1–3 únicas en la base.
- Cursor firmado, separado de los JWT de sesión, válido 15 minutos y vinculado a
  página y selección. No se devuelve ni sigue `paging.next` de Meta; solo se utiliza
  su cursor para construir otra petición al destino fijo. Si cambia la selección,
  responde 409 y el usuario debe pulsar Actualizar publicaciones.
- No autenticado/sin permiso de fijación: 401; especialista inactiva: 403;
  configuración/base no disponible: 503; error Meta:
  502 sanitizado; cuarta fijada: 409; ID/cursor inválido: 422; exceso de consultas: 429.

Una fijada confirmada como no disponible se omite y se completa con publicaciones
recientes. Admin/nutrióloga activa aún pueden desfijar su ID aunque falle Meta o falte el token. Un error
de red no se interpreta como eliminación. La base no conserva copias del contenido.

## 5. Controles y límites de seguridad

- HTTPS a `graph.facebook.com`, sin redirecciones, token en Authorization y campos
  de salida explícitos. Hasta 2 MB por respuesta; timeout de socket de hasta 5 s y
  presupuesto de 12 s para iniciar/comprobar consultas de una petición completa.
  El timeout de socket no equivale a un límite absoluto de tiempo de pared ante
  cualquier comportamiento de red; el despliegue debe imponer también su límite.
- Caché pública por proceso: 60 s, hasta 128 entradas; errores 5 s; huella de
  configuración para no reutilizarla al rotar credenciales. Una edición/eliminación
  de Meta puede tardar hasta esa ventana en reflejarse. No se sirve caché indefinida.
- Por proceso: 30 lecturas/minuto por identidad autenticada, 10 escrituras/minuto
  por actor autorizado y 60 consultas/minuto al proveedor. Respuesta 429 con Retry-After.
  No son límites distribuidos: con varios workers/servidores hace falta un limitador
  común o gateway, dimensionar cuotas y supervisar disponibilidad.
- Solo enlaces HTTPS de Facebook; imágenes HTTPS de Facebook/fbcdn.net/fbsbx.com.
  El navegador solicita esas imágenes directamente: sus hosts reciben la IP.
  Texto React sin HTML ejecutable y enlaces `noopener noreferrer`.
- Auditoría de cambios con ID y rol de actor (Admin/Nutrióloga), página, publicación, acción y fecha;
  sin datos clínicos ni secretos. Respuestas al navegador con `Cache-Control: no-store`.
- `.env` ignorado no es cifrado: limitar permisos locales y usar un gestor de secretos
  al desplegar. No compartir JWT_SECRET con Meta ni guardar tokens en navegador.

Esto no es una auditoría integral ni una garantía de producción. Antes de exponer NURA
se requiere HTTPS, protección del acceso administrativo y del correo/Meta, gestión de
secretos, revisión de dependencias y observabilidad. Sigue pendiente la alerta previa
de Vite 8.1.0; no se actualizaron dependencias dentro de esta tarea. CORS no sustituye
autenticación ni autorización. No implementar pruebas ofensivas contra cuentas reales.

## 6. Verificación reproducible

Desde `backend` (Windows; Unix cambia a `.venv/bin/python`):

```powershell
.venv/Scripts/python.exe facebook_smoke_test.py
.venv/Scripts/python.exe facebook_postgres_test.py
.venv/Scripts/python.exe smoke_test.py
```

La integración necesita Docker y `postgres:18.6`: crea un contenedor propio y bases
`nura_auth_test_*`, valida permisos/persistencia/concurrencia, reseñas y login
unificado; ejecuta los 23 tests actuales de talleres y el smoke de diario/expediente.
Aplica el esquema de cursos 011–015 y Comunidad 008/016 en esa base desechable.
El contenedor y sus volúmenes se eliminan al terminar. No usa credenciales
Meta reales ni bases del proyecto. El navegador es opcional y se indica como omitido
si no se configura. Las pruebas de autenticación de la integración son reales.

Para incluir Edge, instalar `playwright-core` en una carpeta externa. Terminal 1,
desde `frontend`:

```powershell
$env:VITE_API_URL = 'http://localhost:18011'
npm.cmd run dev -- --host 127.0.0.1 --port 15173
```

Terminal 2, desde `backend`:

```powershell
$env:PLAYWRIGHT_MODULE = 'C:\ruta\externa\node_modules\playwright-core'
$env:NURA_WEB_URL = 'http://localhost:15173'
$env:NURA_BROWSER_API_PORT = '18011'
# Opcional: EVIDENCE_DIR apuntando a un directorio externo ya existente.
.venv/Scripts/python.exe facebook_postgres_test.py -v
```

El test arranca `facebook_browser_fixture.py` solo sobre su base desechable: Meta
simulado, pero sesiones, rutas, cursores, selección y permisos reales. Nunca usar ese
fixture como entrypoint normal. Detener Vite de prueba al terminar. Los cinco scripts
de navegador requieren PostgreSQL desechable porque ahora verifican el Foro real;
no ejecutar contra la base local ni con `AUTH_MODE=demo`.

Repetir build, lint y las pruebas de agenda indicadas en README. Ninguna prueba
simulada acredita la lectura de la nueva página real: queda pendiente tras su creación.

## Fuentes oficiales (consulta: 11 nov 2026)
- https://developers.facebook.com/documentation/facebook-login/guides/access-tokens/get-long-lived
- https://developers.facebook.com/documentation/facebook-login/guides/access-tokens
- https://developers.facebook.com/docs/business-management-apis/system-users/install-apps-and-generate-tokens/
- https://developers.facebook.com/docs/graph-api/guides/secure-requests/
- https://developers.facebook.com/docs/facebook-login/access-tokens/debugging-and-error-handling/
