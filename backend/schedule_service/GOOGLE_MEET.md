# Google Meet: preparación de pruebas locales

> **Etapa 2B:** `worker_meet.py` también procesa retiros persistentes encolados al cancelar o reagendar una cita virtual. La reagenda mantiene la cita y el Meet anteriores hasta confirmar una conferencia nueva; si falla, conserva la original. Creación y retiro comparten un bloqueo por cita; los resultados inciertos permanecen pendientes de verificación y se reintentan con espera creciente. Las migraciones 011–018 se probaron en PostgreSQL aislado; su estructura ya estaba presente en el volumen local al verificarlo de solo lectura el 11-11-2026. La reagenda virtual integrada se verificó con Google real en PostgreSQL desechable ese día; los dos eventos sintéticos se retiraron. Antes de desplegar, detener workers anteriores y esperar sus llamadas; no crear ni retirar eventos reales sin autorización. Ver el contrato actualizado en [README.md](README.md).

## Alcance acordado y estado

- Se amplía la primera etapa para incluir Google Meet real, además de citas presenciales.
- La especialista define la modalidad al establecer disponibilidad; las presenciales requieren ubicación y dirección del consultorio.
- Las reservas exitosas quedarán confirmadas de inmediato en esta etapa. Un flujo de aprobación posterior requiere especificación propia.
- Una cuenta organizadora de NURA autorizará al backend a crear los eventos y conferencias.
- Cada cita virtual tendrá un Meet distinto. Se desea un acceso autenticado estable de NURA por paciente que conduzca a la conferencia de su cita; no un código Google reutilizado entre pacientes o citas.
- **Autorización local implementada:** `autorizar_google.py` obtiene consentimiento, valida permisos y comprueba metadatos del calendario primario y capacidad anunciada de Meet. Se verificó con una cuenta de prueba real y se recargó el token en otro proceso. No se crearon eventos.
- **Cliente de conferencias implementado:** `app/google_meet.py` crea y consulta eventos con conferencia Meet y UUID estable por operación; diferencia resultados listos, pendientes y fallidos. Se verificó una creación real y su repetición sin duplicar el evento. El usuario confirmó entrada manual como organizador y participante y un único evento en Calendar al terminar. El evento técnico de ese informe fue verificado y retirado de Google el 11-11-2026.
- **Integración con reservas implementada y verificada:** `POST /api/agenda/citas` crea la cita virtual en estado `preparando`, la cola persistente (`app/meet_queue.py` y `worker_meet.py`) confirma solo con un Meet válido y el acceso virtual autenticado entrega el enlace tras revalidar propiedad y vigencia. El 06-11-2026 se ejecutó una reserva virtual real con autorización: el worker confirmó la cita, Google devolvió un único evento y el enlace coincidió con el de la API. La cita sintética y su evento se conservan.
- **Verificación 11-11-2026:** token OAuth vigente, calendario compatible con Meet, evento técnico creado y consultado como listo, y luego eliminado con `probar_google_meet.py`; no se creó una cita en PostgreSQL. Su informe privado permanece fuera del repositorio y marcado como eliminado.
- **Reagenda virtual integrada verificada 11-11-2026:** con PostgreSQL desechable, se creó el Meet original, se solicitó y aceptó una reagenda, el worker creó el Meet nuevo y confirmó la cita, y el worker de retiros retiró el evento anterior. Después se canceló la cita sintética y se retiró el Meet nuevo. Google confirmó ambas ausencias antes de destruir la base temporal. Sin pacientes reales ni invitados.
- **Pendiente:** definir la política de cierre de eventos externos inciertos que ya no puedan recuperarse. No eliminar eventos normales con la herramienta de pruebas.

## ¿Se pueden usar cuentas personales?

Sí. Para pruebas se puede autorizar una cuenta personal de Google como organizadora y utilizar otra como participante. No hace falta que pertenezcan a especialistas reales. El rol profesional de NURA no se concede por autorizar una cuenta Google.

Usar exclusivamente cuentas de prueba y citas sintéticas. Los eventos se crean en un sistema externo: no enviar datos de pacientes reales, información clínica ni secretos. La cuenta organizadora será responsable de los eventos que cree; no usarla como si ya fuese una cuenta institucional de producción. La disponibilidad de funciones y los controles de admisión dependen de la cuenta y de las políticas de Google.

## Preparar Google Cloud

1. Elegir la cuenta personal que actuará como organizadora de prueba y comprobar que puede usar Google Calendar y Google Meet manualmente.
2. En [Google Cloud Console](https://console.cloud.google.com/), crear o seleccionar un proyecto de pruebas y habilitar **Google Calendar API** en la biblioteca de APIs.
3. Configurar la pantalla de consentimiento en **Google Auth Platform**: nombre de la aplicación y datos de contacto requeridos. Para cuentas personales, seleccionar una audiencia externa; mantenerla en pruebas y añadir las cuentas que autorizarán la aplicación como usuarios de prueba.
4. Para el consentimiento local inicial del backend, crear un cliente OAuth de tipo **Aplicación de escritorio**. Este cliente será distinto del cliente web de inicio de sesión de NURA. La herramienta local utiliza redirección de loopback; no se necesita desplegar una pantalla frontend para ese paso.
5. Descargar el archivo del cliente y guardarlo fuera del repositorio, por ejemplo en `D:\NURA-secretos\google\client_secret.json`. No subirlo a Git ni pegarlo en el chat. La cuenta elegida como organizadora deberá consentir los permisos mediante `autorizar_google.py`.
6. Mantener las credenciales y futuros tokens fuera del repositorio, con acceso limitado al usuario local. No confundir un archivo descargado con una autorización ya concedida.

El inicio de sesión con Google descrito en `docs/GOOGLE_SIGNIN.md` verifica identidad; **no otorga automáticamente permisos para crear eventos o Meet**. La herramienta solicita `calendar.events.owned` para los eventos propios y `calendar.calendars.readonly` para comprobar metadatos y capacidad anunciada de conferencia. La comprobación realiza únicamente un GET al calendario primario; no demuestra aún que una creación real de Meet vaya a terminar correctamente.

En aplicaciones externas en modo de prueba, Google puede limitar la duración de los refresh tokens para alcances como Calendar (habitualmente siete días). Contemplar nueva autorización; no tratar una expiración como permiso para generar un enlace ficticio o reutilizar una conferencia ajena.

## Autorizar y comprobar desde PowerShell

Desde `backend/schedule_service`, instalar las dependencias de `requirements.txt`. Adaptar las siguientes rutas al directorio privado y al nombre real del JSON descargado:

```powershell
..\.venv\Scripts\python.exe autorizar_google.py --credenciales "D:\NURA-secretos\google\client_secret.json" --token "D:\NURA-secretos\google\token_agenda.json"
```

Elegir **la cuenta organizadora**, no la paciente, y conceder los dos permisos. Debe estar añadida a los usuarios de prueba del mismo proyecto OAuth. Un 403 indicando que la aplicación está en pruebas requiere revisar **Google Auth Platform → Público → Usuarios de prueba**; no se resuelve eligiendo otra paciente ni publicando por defecto la aplicación.

La herramienta espera diez minutos (configurable con `--espera` entre 60 y 900 segundos) y recibe el callback exclusivamente en loopback. Si el intento vence o se interrumpe, cerrar la ventana anterior y lanzar uno nuevo. Los errores no muestran códigos OAuth ni respuestas privadas.

El token se guarda únicamente después de verificar permisos y calendario, fuera del repositorio y sin sobrescribir un token existente. En Windows se desactiva la herencia de permisos y se concede acceso solo a la cuenta Windows que ejecuta la herramienta; en otros sistemas se usa modo `0600`. Para comprobarlo después, sin abrir el navegador ni crear eventos:

```powershell
..\.venv\Scripts\python.exe autorizar_google.py --token "D:\NURA-secretos\google\token_agenda.json" --comprobar
```

Una autorización revocada o expirada puede requerir repetir el consentimiento con `--credenciales`, `--token` y `--reautorizar`. Esto reemplaza expresamente el token; no compartir ni versionar esos archivos. `worker_meet.py` usa el token privado para crear/verificar conferencias y procesar retiros; la herramienta de autorización por sí sola no ejecuta reservas.

Pruebas controladas sin cuentas reales ni navegador:

```powershell
..\.venv\Scripts\python.exe -m unittest -v test.test_google_calendar_auth
```

## Prueba real de conferencia (modifica el calendario)

Ejecutar únicamente con autorización para crear un evento técnico. Adaptar las rutas privadas:

```powershell
..\.venv\Scripts\python.exe -m test.probar_google_meet --token "D:\NURA-secretos\google\token_agenda.json" --informe "D:\NURA-secretos\google\meet_prueba.json" --crear
```

La primera ejecución guarda el UUID y las fechas en un informe privado **antes** de llamar a Google. Crea un evento privado de 30 minutos para mañana, sin invitados ni datos de pacientes, sin recordatorios y marcado como transparente para no bloquear disponibilidad. No crea una cita en PostgreSQL. Si Google deja la generación pendiente, la herramienta hace hasta diez consultas adicionales con pausas de un segundo; una respuesta pendiente o fallida nunca devuelve un enlace inventado.

Conservar el informe: repetir `--crear` con el mismo informe mantiene el UUID y el ID de evento. Ante 409 se consulta ese mismo evento y se verifican sus marcas privadas y fechas; no se sustituye por un ID nuevo ni se reutiliza uno ajeno. La idempotencia es dentro del mismo calendario organizador; no cambiar de cuenta o perder el informe durante un reintento. La integración futura deberá persistir esa misma identidad en PostgreSQL y resolver recuperaciones.

Consultar y, opcionalmente, abrir el Meet verificado en el navegador:

```powershell
..\.venv\Scripts\python.exe -m test.probar_google_meet --token "D:\NURA-secretos\google\token_agenda.json" --informe "D:\NURA-secretos\google\meet_prueba.json" --comprobar --abrir
```

`--abrir` no entra automáticamente ni activa cámara o micrófono. Probar manualmente la admisión de las cuentas de organizador y participante según las políticas de Google. El enlace no se imprime en consola: queda en el informe privado, protegido igual que el token.

Después, retirar exclusivamente ese evento de prueba:

```powershell
..\.venv\Scripts\python.exe -m test.probar_google_meet --token "D:\NURA-secretos\google\token_agenda.json" --informe "D:\NURA-secretos\google\meet_prueba.json" --eliminar
```

La eliminación verifica ID, UUID, fechas y marca de prueba antes de operar; no elimina eventos normales ni implementa cancelación de citas de NURA. No recrear una prueba eliminada con el mismo informe. Las pruebas unitarias no ejecutan ninguna de estas operaciones reales:

```powershell
..\.venv\Scripts\python.exe -m unittest -v test.test_google_calendar_auth test.test_google_meet
```

La prueba integrada real de reagenda virtual es opt-in y requiere autorización para crear dos eventos sintéticos. Usa el PostgreSQL desechable de `test_postgres_isolated.py`, no el volumen local; al terminar intenta retirar el Meet original y el nuevo. Desde `backend/schedule_service`:

```powershell
$env:NURA_GOOGLE_REAL_TEST_TOKEN = "D:\NURA-secretos\google\token_agenda.json"
try {
    ..\.venv\Scripts\python.exe -m unittest -v test.test_postgres_isolated
} finally {
    Remove-Item Env:NURA_GOOGLE_REAL_TEST_TOKEN -ErrorAction SilentlyContinue
}
```

No configurar esta variable en CI ni al ejecutar la suite rutinaria. La prueba no imprime el token, enlaces ni IDs de Google. La cola conserva `pendiente` por diseño conservador aunque Google confirme `DELETE`; la prueba comprueba `ultima_salida="retirado"` y confirma que ambos eventos ya no existen antes de destruir la base temporal.

## Implementación y decisiones que faltan

- La reserva virtual y el acceso estable están conectados a la cola persistente y se verificaron con una reserva real.
- Procesar la cola con `worker_meet.py` en un proceso separado; se puede usar `--token <ruta privada>`, `GOOGLE_MEET_TOKEN` y `--una-vez` para una sola pasada. El worker nunca mantiene transacciones abiertas durante la llamada a Google.
- Definir la política de limpieza de eventos inciertos cuando ya no puedan recuperarse y de la cita sintética conservada; hoy se conserva su identificador y el horario se libera si falla la preparación.
- Probar con respuestas controladas y, separadamente, con las cuentas personales autorizadas. La reserva real ya se verificó; no crear eventos adicionales sin autorización.

## Pruebas reales previstas

1. Autorizar solo la cuenta organizadora de prueba y verificar su calendario y capacidad de crear Meet.
2. Crear una cita virtual sintética: comprobar evento, horario/zona y enlace real; abrirlo con las cuentas de prueba según las reglas de admisión de Google.
3. Crear otra cita: debe tener otra conferencia; verificar que otros pacientes de NURA no puedan consultar el enlace de una cita ajena.
4. Comprobar el acceso estable autenticado del paciente cuando su contrato esté definido.
5. Revocar la autorización o simular fallo de Google: no devolver un enlace inventado ni declarar una reserva confirmada sin haber cumplido el contrato acordado.
6. Comprobar reintentos y reservas simultáneas sin duplicar conferencias o citas y limpiar únicamente los eventos sintéticos de prueba.

## Referencias oficiales

- [Crear eventos y conferencias con Calendar API](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert): usar `conferenceDataVersion=1` y `conferenceData.createRequest`; Google advierte sobre privacidad y acceso al reutilizar conferencias entre eventos.
- [Caducidad de códigos de reunión](https://support.google.com/meet/answer/10710509?hl=es): un código de Meet no es una URL garantizada de por vida. La estabilidad del acceso que se desea en NURA es independiente de la vigencia del código Google.
- [OAuth para aplicaciones de escritorio](https://developers.google.com/identity/protocols/oauth2/native-app).
