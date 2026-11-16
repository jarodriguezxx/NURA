"""Google Drive v3 integration for workshop evidence.

Files live in the Google Drive of the account that authorized the app (OAuth refresh
token, scope drive.file): NURA/<taller>/<actividad>/<archivo>. The root folder id is
pinned with GOOGLE_DRIVE_ROOT_FOLDER_ID and created by backend/autorizar_drive.py.

A service account is kept only as a fallback credential: Google gives service accounts
no storage quota, so uploads through them fail with 403 storageQuotaExceeded.

DRIVE_MODE decides how the module behaves:
  real  - talk to Google; every failure becomes a Spanish HTTP 503.
  mock  - never touch Google: deterministic fake ids and a simulated webViewLink.
  auto  - (default) probe Google once per process with a 1-byte canary upload; if it
          works the process stays real, otherwise it stays mock so demos never break.

Every real call passes supportsAllDrives/includeItemsFromAllDrives (shared drives).
"""
import hashlib
import io
import json
import os
import struct
import threading
import uuid
import zlib

from fastapi import HTTPException

try:
    from google.auth.exceptions import GoogleAuthError, TransportError
    from google.oauth2 import service_account
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaIoBaseUpload
    DRIVE_AVAILABLE = True
except ImportError:  # pragma: no cover - the dependency lives in requirements.txt
    DRIVE_AVAILABLE = False

SCOPE_OAUTH = "https://www.googleapis.com/auth/drive.file"
SCOPES_SERVICE_ACCOUNT = ["https://www.googleapis.com/auth/drive"]
ROOT_FOLDER_NAME = "NURA"
FOLDER_MIME = "application/vnd.google-apps.folder"
MOCK_PREFIX = "mock-"  # ids generated in mock mode; recognized (and skipped) in real mode

# RLock: the auto-mode probe resolves the root folder while holding this lock.
_lock = threading.RLock()
_service = None
_root_folder_id = None
_auto_modo = None  # DRIVE_MODE=auto latches True (mock) or False (real) on first use


def _not_configured():
    raise HTTPException(503, "Google Drive no está configurado. Ejecuta backend/autorizar_drive.py y vuelve a intentar.")


def _unavailable():
    raise HTTPException(503, "Falta la librería de Google Drive en el backend. Instala backend/requirements.txt de nuevo.")


def _hay_credenciales():
    return bool(os.getenv("GOOGLE_DRIVE_REFRESH_TOKEN", "").strip()
                or os.getenv("GOOGLE_SERVICE_ACCOUNT_JSON", "").strip()
                or os.getenv("GOOGLE_SERVICE_ACCOUNT_FILE", "").strip())


def _credentials():
    """OAuth refresh token (the account owner's Drive) first, service account as fallback."""
    if not DRIVE_AVAILABLE:
        _unavailable()
    refresh = os.getenv("GOOGLE_DRIVE_REFRESH_TOKEN", "").strip()
    if refresh:
        client_id = os.getenv("GOOGLE_DRIVE_CLIENT_ID", "").strip()
        client_secret = os.getenv("GOOGLE_DRIVE_CLIENT_SECRET", "").strip()
        if not client_id or not client_secret:
            raise HTTPException(503, "Faltan GOOGLE_DRIVE_CLIENT_ID y GOOGLE_DRIVE_CLIENT_SECRET en backend/.env para usar GOOGLE_DRIVE_REFRESH_TOKEN.")
        try:
            return Credentials(token=None, refresh_token=refresh,
                              token_uri="https://oauth2.googleapis.com/token",
                              client_id=client_id, client_secret=client_secret,
                              scopes=[SCOPE_OAUTH])
        except ValueError:
            raise HTTPException(503, "Las credenciales de Google Drive no son válidas. Vuelve a ejecutar backend/autorizar_drive.py.") from None
    info = os.getenv("GOOGLE_SERVICE_ACCOUNT_JSON", "").strip()
    path = os.getenv("GOOGLE_SERVICE_ACCOUNT_FILE", "").strip()
    try:
        if info:
            return service_account.Credentials.from_service_account_info(json.loads(info), scopes=SCOPES_SERVICE_ACCOUNT)
        if path:
            return service_account.Credentials.from_service_account_file(path, scopes=SCOPES_SERVICE_ACCOUNT)
    except (ValueError, OSError, json.JSONDecodeError):
        raise HTTPException(503, "Las credenciales de Google Drive no son válidas. Revisa GOOGLE_SERVICE_ACCOUNT_FILE.") from None
    _not_configured()


def drive():
    """Shared Drive v3 client; built once per process."""
    global _service
    if not DRIVE_AVAILABLE:
        _unavailable()
    if _hay_credenciales():
        with _lock:
            if _service is None:
                try:
                    _service = build("drive", "v3", credentials=_credentials(), cache_discovery=False)
                except (GoogleAuthError, TransportError, ValueError, OSError):
                    raise HTTPException(503, "No se pudo iniciar Google Drive. Revisa las credenciales.") from None
            return _service
    _not_configured()


# ------------------------------------------------------------------- modes


def _es_mock():
    """True when files must be simulated. auto latches one decision per process."""
    global _auto_modo
    modo = (os.getenv("DRIVE_MODE", "auto") or "auto").strip().lower()
    if modo == "mock":
        return True
    if modo == "real":
        return False
    with _lock:
        if _auto_modo is None:
            _auto_modo = not _google_responde()
            print("[drive] " + ("modo mock: los enlaces de Drive serán simulados."
                                if _auto_modo else "modo real: Google Drive respondió al sondeo."), flush=True)
        return _auto_modo


def _google_responde():
    """One-shot probe: resolve the root and push 1 byte. Any failure means mock mode."""
    try:
        if not DRIVE_AVAILABLE or not _hay_credenciales():
            return False
        raiz = _raiz_sondeo()
        if not raiz:
            return False
        media = MediaIoBaseUpload(io.BytesIO(b"ping"), mimetype="text/plain", resumable=True)
        creado = drive().files().create(
            body={"name": "nura-ping.tmp", "mimeType": "text/plain", "parents": [raiz]},
            media_body=media, fields="id", supportsAllDrives=True).execute()
        drive().files().delete(fileId=creado["id"], supportsAllDrives=True).execute()
        return True
    except Exception:  # any Google/auth/transport failure: this process simulates Drive
        return False


def _raiz_sondeo():
    """Root for the probe without raising: pinned id wins, else the NURA folder."""
    pinned = os.getenv("GOOGLE_DRIVE_ROOT_FOLDER_ID", "").strip()
    if pinned:
        drive().files().get(fileId=pinned, fields="id", supportsAllDrives=True).execute()
        return pinned
    return _find_folder("root", ROOT_FOLDER_NAME)


# --------------------------------------------------------------- translate


def _translate(error):
    """Map Google failures to actionable Spanish messages."""
    status = getattr(error, "status_code", None) or getattr(getattr(error, "resp", None), "status", None)
    if status == 404:
        raise HTTPException(503, "Google Drive no encontró la carpeta configurada. Revisa GOOGLE_DRIVE_ROOT_FOLDER_ID.") from None
    if status in (401, 403):
        raise HTTPException(503, "Google Drive no permitió la operación. Vuelve a ejecutar backend/autorizar_drive.py o revisa los permisos de la carpeta NURA.") from None
    raise HTTPException(503, "Google Drive rechazó la operación. Intenta de nuevo en unos momentos.") from None


def _call(operation):
    """Run a Drive call translating auth, transport and API failures."""
    try:
        return operation()
    except HttpError as error:
        _translate(error)
    except (GoogleAuthError, TransportError, TimeoutError, OSError):
        raise HTTPException(503, "No se pudo conectar con Google Drive. Intenta de nuevo en unos momentos.") from None


def _escape(value):
    return str(value).replace("\\", "\\\\").replace("'", "\\'")


def _find_folder(parent_id, nombre):
    query = (f"name = '{_escape(nombre)}' and '{parent_id}' in parents and "
             f"mimeType = '{FOLDER_MIME}' and trashed = false")
    result = _call(lambda: drive().files().list(q=query, fields="files(id)", pageSize=1,
                                                supportsAllDrives=True,
                                                includeItemsFromAllDrives=True).execute())
    files = result.get("files") or []
    return files[0]["id"] if files else None


def _create_folder(parent_id, nombre):
    body = {"name": nombre, "mimeType": FOLDER_MIME, "parents": [parent_id]}
    created = _call(lambda: drive().files().create(body=body, fields="id",
                                                   supportsAllDrives=True).execute())
    return created["id"]


# ------------------------------------------------------------ mock helpers


def _mock_carpeta(parent_id, nombre):
    """Deterministic fake folder id: the same hierarchy always resolves to the same id."""
    semilla = f"{parent_id}|{nombre}".encode("utf-8")
    return MOCK_PREFIX + "f-" + hashlib.sha1(semilla).hexdigest()[:20]


def _mock_archivo():
    return MOCK_PREFIX + "a-" + uuid.uuid4().hex[:24]


def _mock_enlace(file_id):
    return f"https://drive.google.com/file/d/{file_id}/view"


def enlace_archivo(file_id):
    """Secure webViewLink built from a stored id (the API never persists real links for
    the dossier, only its id). Same shape in mock and real mode."""
    if not file_id:
        return None
    return _mock_enlace(file_id)


def _png_solido(ancho, alto, rgb):
    """Minimal valid PNG of a solid color, built with only the standard library."""
    def chunk(tipo, datos):
        base = tipo + datos
        return struct.pack(">I", len(datos)) + base + struct.pack(">I", zlib.crc32(base) & 0xFFFFFFFF)

    filas = b"".join(b"\x00" + bytes(rgb) * ancho for _ in range(alto))
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", ancho, alto, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(filas))
            + chunk(b"IEND", b""))


def _pdf_simulado():
    """Minimal one-page PDF so the mock preview has something real to render."""
    cuerpo = b"BT /F1 16 Tf 18 60 Td (NURA - vista previa simulada) Tj ET"
    objetos = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 144] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(cuerpo)).encode() + b" >>\nstream\n" + cuerpo + b"\nendstream",
    ]
    salida = bytearray(b"%PDF-1.4\n")
    offsets = []
    for numero, objeto in enumerate(objetos, start=1):
        offsets.append(len(salida))
        salida += f"{numero} 0 obj\n".encode() + objeto + b"\nendobj\n"
    inicio = len(salida)
    salida += b"xref\n0 6\n0000000000 65535 f \n"
    for offset in offsets:
        salida += f"{offset:010d} 00000 n \n".encode()
    salida += f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{inicio}\n%%EOF".encode()
    return bytes(salida)


_placeholders = {}


def _placeholder(mime):
    """Deterministic preview bytes for mock mode: a light panel for images, a page for PDFs."""
    clave = "imagen" if str(mime).startswith("image/") else "pdf"
    if clave not in _placeholders:
        _placeholders[clave] = (_png_solido(320, 180, (245, 237, 243)) if clave == "imagen"
                                else _pdf_simulado())
    return _placeholders[clave]


# --------------------------------------------------------------- hierarchy


def root_folder():
    """Real root: the pinned id (validated) or the NURA folder. Mock root: pinned or fake."""
    global _root_folder_id
    pinned = os.getenv("GOOGLE_DRIVE_ROOT_FOLDER_ID", "").strip()
    if _es_mock():
        return pinned or MOCK_PREFIX + "root"
    with _lock:
        if _root_folder_id:
            return _root_folder_id
        if not pinned:
            found = _find_folder("root", ROOT_FOLDER_NAME)
            if not found:
                raise HTTPException(503, f"No se encontró la carpeta {ROOT_FOLDER_NAME} en Google Drive. Ejecuta backend/autorizar_drive.py.")
            _root_folder_id = found
            return found
        _call(lambda: drive().files().get(fileId=pinned, fields="id", supportsAllDrives=True).execute())
        _root_folder_id = pinned
        return pinned


def child_folder(parent_id, nombre, existente=None):
    """Reuse the id stored in the database; otherwise find or create the folder."""
    if existente:
        if not str(existente).startswith(MOCK_PREFIX):
            return existente          # real id, or a real id reused while mocking
        if _es_mock():
            return existente          # still mocking: keep the simulated hierarchy
        # A stale mock id in real mode falls through and resolves a real folder.
    elif _es_mock():
        return _mock_carpeta(parent_id, nombre)
    found = _find_folder(parent_id, nombre)
    return found or _create_folder(parent_id, nombre)


def upload_file(folder_id, nombre, mime, data):
    """Store bytes in the activity folder and return its id and secure webViewLink."""
    if _es_mock():
        file_id = _mock_archivo()
        return file_id, _mock_enlace(file_id)
    media = MediaIoBaseUpload(io.BytesIO(data), mimetype=mime, resumable=True)
    body = {"name": nombre, "parents": [folder_id]}
    created = _call(lambda: drive().files().create(body=body, media_body=media, fields="id,webViewLink",
                                                   supportsAllDrives=True).execute())
    link = created.get("webViewLink") or f"https://drive.google.com/file/d/{created['id']}/view"
    return created["id"], link


def update_file(file_id, nombre, mime, data):
    """Overwrite the bytes of an existing file, keeping its id and webViewLink (Drive
    keeps the previous content as a version). Returns (file_id, webViewLink)."""
    if _es_mock() or str(file_id or "").startswith(MOCK_PREFIX):
        enlace = _mock_enlace(file_id) if file_id else _mock_enlace(_mock_archivo())
        return file_id or _mock_archivo(), enlace
    media = MediaIoBaseUpload(io.BytesIO(data), mimetype=mime, resumable=True)
    updated = _call(lambda: drive().files().update(fileId=file_id, body={"name": nombre},
                                                   media_body=media, fields="id,webViewLink",
                                                   supportsAllDrives=True).execute())
    link = updated.get("webViewLink") or f"https://drive.google.com/file/d/{updated['id']}/view"
    return updated["id"], link


def delete_file(file_id, silencioso=True):
    """Remove a file from Drive. By default it is best effort cleanup after a failed write;
    silencioso=False lets user-triggered deletions surface the failure instead of orphaning."""
    if not file_id:
        return
    if str(file_id).startswith(MOCK_PREFIX):
        return  # created in mock mode: nothing was ever stored in Drive
    if _es_mock():
        # Google is unreachable in this process (or forced mock): cannot delete real files.
        # Files uploaded in an earlier real run stay in Drive; see docs/GOOGLE_DRIVE.md.
        return
    if not DRIVE_AVAILABLE:
        if silencioso:
            return
        _unavailable()
    try:
        _call(lambda: drive().files().delete(fileId=file_id, supportsAllDrives=True).execute())
    except HTTPException:
        if not silencioso:
            raise


def download_file(file_id, mime="application/pdf"):
    """Bytes of a stored file so the API can serve inline previews (JWT in the header).

    Mock mode (or a mock id) answers with deterministic placeholder bytes and never
    touches Google, so demos and tests keep working without credentials.
    """
    if not file_id:
        raise HTTPException(404, "Este archivo ya no está en Google Drive.")
    if _es_mock() or str(file_id).startswith(MOCK_PREFIX):
        return _placeholder(mime)
    try:
        return drive().files().get_media(fileId=file_id, supportsAllDrives=True).execute()
    except HttpError as error:
        status = getattr(error, "status_code", None) or getattr(getattr(error, "resp", None), "status", None)
        if status == 404:
            raise HTTPException(404, "Este archivo ya no está en Google Drive.") from None
        _translate(error)
    except (GoogleAuthError, TransportError, TimeoutError, OSError):
        raise HTTPException(503, "No se pudo conectar con Google Drive. Intenta de nuevo en unos momentos.") from None


def rename_file(file_id, nombre):
    """Keep the Drive name in sync with an edited title. Best effort on purpose: the
    stored webViewLink never changes, so a failure is only a cosmetic mismatch."""
    if not file_id or str(file_id).startswith(MOCK_PREFIX) or _es_mock():
        return
    try:
        _call(lambda: drive().files().update(fileId=file_id, body={"name": nombre},
                                             supportsAllDrives=True).execute())
    except HTTPException:
        return


# ------------------------------------------------------------------- sharing
#
# Permissions make the stored webViewLink usable outside the authenticated proxy:
#   - resources on a vista_previa ficha → anyone with the link can view (the preview
#     visitor is not enrolled, so the proxy would refuse her);
#   - resources of private fichas and one's own evidence → reader granted to the
#     patient's Google email (the file is owned by the app's OAuth account).
# Everything here is idempotent (list first) and best effort: a Drive failure never
# breaks the request, because the proxy preview keeps working without the link.

def _permisos(file_id):
    """Existing permissions of a file we own (id, type, role, emailAddress)."""
    result = _call(lambda: drive().permissions().list(
        fileId=file_id, fields="permissions(id,type,role,emailAddress)",
        supportsAllDrives=True).execute())
    return result.get("permissions") or []


def _compartible(file_id):
    return bool(file_id) and not str(file_id).startswith(MOCK_PREFIX) and not _es_mock()


def asegurar_lectura_publica(file_id):
    """'Anyone with the link' as reader, once. Best effort; silent in mock mode."""
    if not _compartible(file_id):
        return
    try:
        if any(permiso.get("type") == "anyone" and permiso.get("role") in ("reader", "writer")
               for permiso in _permisos(file_id)):
            return
        _call(lambda: drive().permissions().create(
            fileId=file_id, body={"type": "anyone", "role": "reader"},
            supportsAllDrives=True).execute())
    except HTTPException:
        return  # the proxy preview keeps working without the public link


def asegurar_lectura_correo(file_id, correo):
    """Reader for one Google account by email, once. Best effort: a non-Google address
    is refused by Google and simply stays without the direct link."""
    correo = (correo or "").strip().lower()
    if not correo or not _compartible(file_id):
        return
    try:
        if any(permiso.get("type") == "user" and permiso.get("role") in ("reader", "writer")
               and (permiso.get("emailAddress") or "").strip().lower() == correo
               for permiso in _permisos(file_id)):
            return
        _call(lambda: drive().permissions().create(
            fileId=file_id, body={"type": "user", "role": "reader", "emailAddress": correo},
            supportsAllDrives=True, sendNotificationEmail=False).execute())
    except HTTPException:
        return  # the proxy preview keeps working without the direct link


def quitar_lectura_publica(file_id):
    """Revoke the 'anyone' reader permission (e.g. the ficha left the preview). Best effort."""
    if not _compartible(file_id):
        return
    try:
        for permiso in _permisos(file_id):
            if permiso.get("type") == "anyone" and permiso.get("role") in ("reader", "writer"):
                _call(lambda id_permiso=permiso["id"]: drive().permissions().delete(
                    fileId=file_id, permissionId=id_permiso, supportsAllDrives=True).execute())
    except HTTPException:
        return


def quitar_lectura_correo(file_id, correo):
    """Revoke the reader granted to one email (e.g. the patient left the course). Best effort."""
    correo = (correo or "").strip().lower()
    if not correo or not _compartible(file_id):
        return
    try:
        for permiso in _permisos(file_id):
            if permiso.get("type") == "user" and permiso.get("role") in ("reader", "writer") \
                    and (permiso.get("emailAddress") or "").strip().lower() == correo:
                _call(lambda id_permiso=permiso["id"]: drive().permissions().delete(
                    fileId=file_id, permissionId=id_permiso, supportsAllDrives=True).execute())
    except HTTPException:
        return
