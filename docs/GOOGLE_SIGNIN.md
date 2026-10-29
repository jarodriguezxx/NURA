# Activar Continuar con Google en NURA

La implementacion esta en una rama local. No se debe subir ni integrar en develop sin autorizacion explicita de Jaime. El boton permanece desactivado mientras no haya un ID real de cliente.

## Configuracion en Google

1. Abrir Google Cloud Console y elegir o crear el proyecto del equipo.
2. Configurar la pantalla de consentimiento de Google Auth Platform (nombre NURA y correos de contacto). Elegir la audiencia apropiada; si esta en pruebas, agregar las cuentas de prueba cuando Google lo requiera.
3. Crear un cliente OAuth de tipo **Aplicacion web**.
4. En **Origenes de JavaScript autorizados**, agregar `http://localhost` y `http://localhost:5173`. Para publicar se agrega el origen HTTPS real.
5. Copiar el **ID de cliente** que termina en `.apps.googleusercontent.com`. Esta integracion usa Google Identity Services con ventana emergente; no necesita secreto de cliente ni una URI de redireccion del backend.

Referencia oficial: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid

## Configuracion local

Instalar las dependencias actualizadas de backend/requirements.txt. En backend/.env agregar, sin reemplazar las credenciales de PostgreSQL:

```env
GOOGLE_CLIENT_ID=ID_REAL.apps.googleusercontent.com
FRONTEND_ORIGIN=http://localhost:5173
```

No escribir el ID ficticio del ejemplo como si fuera un cliente real. El ID es publico; las contrasenas y JWT_SECRET deben permanecer privadas. La configuracion de frontend recibe el ID desde el backend: no hace falta duplicarlo en frontend/.env.

Para volumenes existentes aplicar backend/migrations/002_google_signin.sql a auth_db. No borra ni cambia usuarios existentes. Los volumenes nuevos reciben las tablas desde docker-init/06-google-signin.sql.

```powershell
cd C:\NURA\NURA
Get-Content -Raw backend/migrations/002_google_signin.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1
```

Reiniciar el backend para que cargue GOOGLE_CLIENT_ID. Abrir NURA en http://localhost:5173, usando exactamente ese origen. El backend local esta en http://localhost:8000 y PostgreSQL en 127.0.0.1:5433.

## Comportamiento

- El boton oficial aparece en registro e inicio de sesion al configurar Google. No se inicia One Tap ni se selecciona automaticamente una cuenta. Cerrar la ventana de Google permite cancelar sin guardar cuentas.
- El servidor verifica la firma, emisor, audiencia, vencimiento, nonce y correo verificado del ID token. Nunca toma nombre, correo ni rol de un perfil enviado libremente por el navegador.
- Cada intento usa una cookie HttpOnly SameSite=Strict y un nonce de cinco minutos, consumido una sola vez en PostgreSQL. Las operaciones de Google exigen el origen autorizado. Usar HTTPS en despliegues para que la cookie sea Secure.
- Una identidad Google nueva crea una cuenta Paciente y una fila en cuenta_social, usando el sub estable de Google. No almacena tokens de Google ni contrasenas de Google. La columna local de contrasena contiene un hash aleatorio que nadie conoce, para conservar el esquema existente.
- Los accesos posteriores usan proveedor/sub. No reemplazan el correo, nombre ni rol de NURA con datos nuevos de Google.
- Si el correo ya pertenece a una cuenta NURA sin esa identidad Google vinculada, se rechaza la vinculacion automatica. El usuario debe entrar con su contrasena. Desde Mi perfil (pacientes) o Perfil (especialistas), Cuentas conectadas permite vincular Google confirmando la contrasena actual de NURA y eligiendo el mismo correo. No cambia nombre, correo, rol ni contrasena. Requiere JWT valido, desafio de un solo uso y token Google verificado. Una identidad ya vinculada a otra cuenta se rechaza.
- Para altas se admiten correos verificados de Gmail o administrados por Google Workspace. Los correos externos sin hd deben usar el registro con contrasena, porque Google no garantiza su propiedad actual.
- Gmail/Workspace no se considera permiso de especialista: el registro publico siempre crea pacientes.

## Verificacion

Instalar backend/requirements-dev.txt para las pruebas. google_smoke_test.py exige una base temporal cuyo DB_NAME comience por nura_auth_test_. Usa una clave RSA efimera y sustituye solo la descarga de certificados dentro de las pruebas: ejercita la validacion criptografica real de google-auth, los endpoints y PostgreSQL sin cuentas externas. No existe un modo que acepte esos certificados en la aplicacion normal.

Comprobar Google real despues de configurar el cliente: cuenta nueva, segundo acceso sin duplicados, cancelacion, correo local ya registrado y logout. La prueba con cuentas reales queda pendiente hasta contar con ese ID y consentimiento. El acceso normal por correo y contrasena sigue disponible.

Vite configura los encabezados locales Referrer-Policy=no-referrer-when-downgrade y Cross-Origin-Opener-Policy=same-origin-allow-popups para el acceso emergente. En despliegues HTTPS configurar los encabezados equivalentes en el servidor de frontend segun la guia oficial; estos encabezados de Vite solo afectan el servidor de desarrollo.

## Vincular una cuenta existente
1. Iniciar sesion con el correo y contrasena de NURA.
2. Abrir Mi perfil (pacientes) o Perfil (especialistas), en Google.
3. Confirmar la contrasena actual y pulsar Continuar para vincular Google.
4. Elegir en el boton oficial la cuenta Google con el mismo correo.
5. Esperar la confirmacion de vinculacion. Despues se puede cerrar sesion y entrar con Google.
El acceso con Google abre directamente Inicio del panel en /mi-espacio, con el rol guardado en PostgreSQL. La vinculacion permanece en PostgreSQL; el JWT sigue solo en memoria del navegador. No se incluye desvinculacion ni cambio de correo.
GET /auth/google/link consulta el estado con JWT. POST /auth/google/link recibe credential y password, exige JWT y origen autorizado. La contrasena solo se envia al backend NURA.
Pruebas adicionales: vinculacion, preservacion de cuenta/rol/contraseña, acceso posterior con Google, repeticion del desafio, sesion ausente o vencida, contrasena incorrecta, correo diferente, origen ajeno e identidad ocupada. Se ejecutan exclusivamente en una base temporal nura_auth_test_*.

## Mensajes de consola y ciclo de Google
GIS se inicializa una sola vez por documento. Registro, acceso y vinculacion comparten el desafio vigente; las respuestas tardias de una pantalla desmontada se descartan. Un desafio usado o vencido requiere actualizar la pagina; nunca se reutiliza para otro acceso ni se elimina su validacion del servidor. Cerrar sesion abre un documento nuevo sin conservar JWT.
La cabecera local sigue siendo Cross-Origin-Opener-Policy: same-origin-allow-popups. Los avisos emitidos por ventanas de Google no se silencian ni justifican desactivar protecciones. React DevTools es un aviso de desarrollo. ERR_BLOCKED_BY_CLIENT en play.google.com/log corresponde al registro de Google bloqueado por el navegador o una extension, y es distinto de un fallo de /auth/google.
Pruebas del coordinador: node --test frontend/tests/googleCoordinator.test.js desde la raiz.
