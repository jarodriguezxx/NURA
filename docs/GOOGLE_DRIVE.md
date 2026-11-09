# Google Drive para evidencias de talleres

El backend sube los archivos que las pacientes envían en sus actividades a Google Drive con **OAuth de la cuenta que autoriza la app** (por ejemplo, la nutriologa) y guarda en PostgreSQL únicamente el enlace seguro (`webViewLink`). Nunca se guarda el archivo en el servidor ni la contraseña de la cuenta.

Los archivos caen en el Drive **personal** de la cuenta que autorizó: esa cuenta es la única que los ve (las pacientes de la demo no tienen cuenta Google y sus enlaces no abren; ver [Límites conocidos](#límites-conocidos)).

## Jerarquía

```
NURA/                       ← carpeta raíz, creada por backend/autorizar_drive.py
└── Alimentación consciente ← una por taller (la crea el backend)
    └── Reporte del plato   ← una por actividad (la crea el backend)
        └── foto-plato.jpg  ← evidencias de las pacientes
```

## Configuración (una sola vez)

1. En [Google Cloud Console](https://console.cloud.google.com/) crea o elige el proyecto y habilita **Google Drive API**.
2. **APIs y servicios → Pantalla de consentimiento de OAuth**: agrega el alcance `.../auth/drive.file` (si la app está en **Testing**, agrega `ioanorozcona@ittepic.edu.mx` como usuario de prueba).
3. **APIs y servicios → Credenciales → Crear credenciales → ID de cliente OAuth**, tipo **Aplicación de escritorio**. (Este es distinto del ID de Google Sign-In público `GOOGLE_CLIENT_ID`.)
4. En `backend/.env` deja los dos valores nuevos:

```env
GOOGLE_DRIVE_CLIENT_ID=...
GOOGLE_DRIVE_CLIENT_SECRET=...
```

5. Genera el refresh token y la carpeta raíz, corriendo desde `backend/`:

```powershell
.\.venv\Scripts\python.exe autorizar_drive.py
```

Abre el navegador, aprueba el acceso y el script imprime las líneas exactas para pegar en `.env`:

```env
GOOGLE_DRIVE_REFRESH_TOKEN=...
GOOGLE_DRIVE_ROOT_FOLDER_ID=...
```

6. Reinicia el backend (uvicorn no relee `.env` en caliente).

## DRIVE_MODE

`DRIVE_MODE=auto|real|mock` decide cómo se comporta el módulo:

| Modo | Comportamiento |
| --- | --- |
| `real` | Habla con Google. Cada fallo se traduce a un **503** en español. |
| `mock` | Nunca toca Google: genera IDs `mock-…` y un enlace simulado `https://drive.google.com/file/d/mock-…/view`. |
| `auto` (default) | Al primer uso hace un sondeo de 1 byte contra Drive. Si responde, el proceso queda en `real`; si no, queda en `mock` (una sola decisión por proceso: no se mezclan reales y simulados en la misma corrida). |

Con `auto` y sin credenciales, la demo siempre arranca en `mock`: nunca truena por Drive.

## Comportamiento

- `GOOGLE_DRIVE_ROOT_FOLDER_ID` se usa tal cual; si está vacío, el backend localiza `NURA` por nombre en la raíz de la cuenta autorizada y lo guarda en memoria durante el proceso.
- Si `NURA` no existe, el envío responde **503** con un mensaje claro; el backend **no** crea una carpeta raíz por su cuenta (la crea `autorizar_drive.py`) para evitar duplicados.
- Subcarpetas de taller y actividad: se reutiliza el id guardado en `carpeta_drive_id`; si no existe, se busca por nombre dentro del padre y solo entonces se crea.
- Errores de permisos, red o credenciales se traducen a mensajes en español (503). Nunca se responde con un enlace inventado ni se deja un archivo huérfano en Drive si falla el registro en la base.
- Al eliminar: Drive se limpia primero; si falla, la petición aborta con 503 y no se borra nada. Al borrar una actividad se borra **su carpeta** y Drive se encarga de los archivos de adentro: la cascada existe pero es **asíncrona** (medida en ~3.5 s sobre la API real), por lo que el E2E sondea en lugar de verificar al instante. Borrar un recurso o una evidencia sí borra su archivo primero y la fila después.
- Vista previa en línea: los endpoints `GET .../resources/{id}/archivo` y `GET .../evidencias/{id}/archivo` descargan el archivo desde Drive y lo sirven por HTTP validando el **JWT en el encabezado** (jamás en la query string). El frontend usa esos bytes para mostrar las imágenes PNG/JPG dentro de la aplicación; en modo `mock` devuelven un PNG/PDF generado localmente.
- Renombrar un recurso de tipo archivo actualiza también el nombre en Drive (mejor esfuerzo: si Drive falla, el enlace guardado sigue siendo válido y solo difiere el nombre cosmético).

## Límites conocidos

- **Enlaces de pacientes en la demo**: `demo@nura.com` no es cuenta Google, así que "Abrir en Drive" no abre para ellas. Ya no bloquea la demo porque las **imágenes** (recursos y evidencias) se previsualizan en línea a través del proxy autenticado; siguen sin verse en línea los **PDF** (solo enlace) y cualquier archivo no imagen.
- **Refresh token en Testing**: las apps en modo Testing expiran el token a los **7 días**. Vuelve a correr `autorizar_drive.py` y actualizar `.env`.
- **Archivos simulados**: en modo `mock` los IDs empiezan con `mock-` y no existen en Google; si más adelante pasas a `real`, esos registros quedan como evidencia de la demo (borrarlos desde la UI, no desde Drive).

## Alternativa: cuenta de servicio

Queda documentada como camino alternativo. Google **no da cuota de almacenamiento** a las cuentas de servicio (`storageQuotaExceeded`: *"Service Accounts do not have storage quota"*), por lo que la subida real falla con 403 salvo que se use una **unidad compartida** creada por un humano y compartida con `nura-drive@nura-513501.iam.gserviceaccount.com` como editor. `drive_service.py` aún acepta `GOOGLE_SERVICE_ACCOUNT_FILE` / `GOOGLE_SERVICE_ACCOUNT_JSON` como respaldo de credenciales.

## Verificación rápida

```powershell
backend\.venv\Scripts\python.exe -c "import os;from dotenv import load_dotenv;load_dotenv('backend/.env');import sys;sys.path.insert(0,'backend');from app.modules.talleres import drive_service;print(drive_service.root_folder())"
```

Debe imprimir el id de la carpeta `NURA`. Si responde 503, revisa credenciales y que la carpeta exista.

## Pruebas

- `backend/taller_smoke_test.py` nunca llama a Google: el servicio de Drive está mockeado (incluida la cascada de borrado de carpetas, que el fake replica) y la base es temporal `nura_auth_test_*` (18 tests).
- Con el backend corriendo y `DRIVE_MODE=auto` (sin credenciales), un envío de evidencia responde 200 con un enlace simulado `drive.google.com/file/d/mock-…/view` (E2E del modo mock, 14 checks).
- E2E real (`Temp/opencode/e2e_drive_real.py`, corriendo desde `backend/`): sube evidencia y recurso a través de la API, verifica en Drive el archivo, el `webViewLink`, la jerarquía `NURA/taller/actividad` y que los borrados no dejan huérfanos (24 checks); al final limpia sus propias carpetas y filas.
- E2E real de los endpoints nuevos (`Temp/opencode/e2e_preview_real.py`, 40 checks): vista previa por proxy (dueña/especialista/401), edición de comentario, borrado de evidencia Drive-primero, renombrado que sigue a Drive, edición de enlace, permisos 403/404/422, borrado de actividad con **cascada** (archivo y carpeta fuera, filas en cascada) y el experimento que mide el tiempo de la cascada de carpetas; al final limpia todo lo que creó.
