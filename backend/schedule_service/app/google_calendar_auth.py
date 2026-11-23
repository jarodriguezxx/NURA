"""Configuración OAuth local de Calendar; no crea ni modifica eventos."""
import csv
import json
import logging
import os
from pathlib import Path
import subprocess
import tempfile

from google.auth.transport.requests import AuthorizedSession
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = (
    "https://www.googleapis.com/auth/calendar.events.owned",
    "https://www.googleapis.com/auth/calendar.calendars.readonly",
)
TOKEN_URI = "https://oauth2.googleapis.com/token"
REPO_ROOT = Path(__file__).resolve().parents[3]


class GoogleSetupError(ValueError):
    """Error seguro para mostrar sin datos de respuestas ni credenciales."""


def ruta_privada(value):
    path = Path(value).expanduser().resolve()
    if path.is_relative_to(REPO_ROOT):
        raise GoogleSetupError("Guarda las credenciales y tokens fuera del repositorio.")
    return path


def leer_json_privado(path):
    path = ruta_privada(path)
    try:
        if path.stat().st_size > 65536:
            raise GoogleSetupError("El archivo de autorización no tiene el formato esperado.")
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict):
            raise GoogleSetupError("El archivo de autorización no tiene el formato esperado.")
        return data
    except (OSError, UnicodeError, json.JSONDecodeError):
        raise GoogleSetupError("No se pudo leer el archivo privado de autorización.") from None


def autorizar_cuenta(path, espera=600):
    config = leer_json_privado(path)
    installed = config.get("installed")
    if not isinstance(installed, dict):
        raise GoogleSetupError("Se requiere el JSON de un cliente OAuth de aplicación de escritorio.")
    if (installed.get("token_uri") != TOKEN_URI
            or installed.get("auth_uri") not in ("https://accounts.google.com/o/oauth2/auth",
                                                 "https://accounts.google.com/o/oauth2/v2/auth")
            or not isinstance(installed.get("client_id"), str)
            or not installed["client_id"].endswith(".apps.googleusercontent.com")
            or not installed.get("client_secret")):
        raise GoogleSetupError("El cliente OAuth no contiene los endpoints y datos esperados de Google.")
    try:
        flow = InstalledAppFlow.from_client_config(config, scopes=list(SCOPES), autogenerate_code_verifier=True)
        logger = logging.getLogger("google_auth_oauthlib.flow")
        disabled = logger.disabled
        logger.disabled = True  # El callback contiene un código OAuth; no registrarlo.
        try:
            credentials = flow.run_local_server(
                host="127.0.0.1", port=0, open_browser=True, timeout_seconds=espera,
                authorization_prompt_message="Autoriza la cuenta organizadora en el navegador.",
                success_message="Autorizacion recibida. Puedes cerrar esta ventana y volver a NURA.",
                access_type="offline", prompt="consent",
            )
        finally:
            logger.disabled = disabled
    except Exception:
        # Las excepciones OAuth pueden contener códigos o respuestas privadas.
        raise GoogleSetupError("No se completó la autorización de Google. Revisa consentimiento, usuarios de prueba y conexión.") from None
    comprobar_credencial(credentials)
    return credentials


def comprobar_credencial(credentials):
    granted = credentials.granted_scopes
    if (not credentials.refresh_token or not credentials.has_scopes(SCOPES)
            or (granted is not None and not set(SCOPES).issubset(granted))):
        raise GoogleSetupError("Faltan permisos o acceso sin conexión. Vuelve a autorizar ambos permisos de Calendar.")


def cargar_token(path):
    return credenciales_desde_datos(leer_json_privado(path))


def credenciales_desde_datos(data):
    if not isinstance(data, dict) or data.get("token_uri") != TOKEN_URI:
        raise GoogleSetupError("El token no corresponde al endpoint esperado de Google.")
    try:
        credentials = Credentials.from_authorized_user_info(data)
    except (ValueError, TypeError):
        raise GoogleSetupError("El token privado no tiene el formato esperado.") from None
    comprobar_credencial(credentials)
    return credentials


def verificar_calendario(credentials):
    comprobar_credencial(credentials)
    try:
        with AuthorizedSession(credentials) as session:
            response = session.get("https://www.googleapis.com/calendar/v3/calendars/primary", timeout=20)
            if response.status_code != 200:
                raise GoogleSetupError("No se pudo consultar el calendario. Revisa API habilitada, permisos y autorización vigente.")
            data = response.json()
    except GoogleSetupError:
        raise
    except Exception:
        raise GoogleSetupError("No se pudo verificar Google Calendar. Revisa conexión y autorización vigente.") from None
    properties = data.get("conferenceProperties") if isinstance(data, dict) else None
    solutions = properties.get("allowedConferenceSolutionTypes") if isinstance(properties, dict) else None
    if not isinstance(solutions, list) or "hangoutsMeet" not in solutions:
        raise GoogleSetupError("El calendario no anuncia capacidad para crear Google Meet. Revisa la cuenta organizadora.")


def proteger_archivo(path):
    if os.name == "nt":
        # Sin herencia: el token queda accesible solo a la cuenta Windows actual.
        result = subprocess.run(["whoami.exe", "/user", "/fo", "csv", "/nh"],
                                check=True, capture_output=True, text=True)
        sid = next(csv.reader(result.stdout.strip().splitlines()))[1]
        if not sid.startswith("S-1-"):
            raise GoogleSetupError("No se pudo establecer el propietario del token.")
        subprocess.run(["icacls.exe", str(path), "/inheritance:r", "/grant:r", f"*{sid}:(F)"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        path.chmod(0o600)


def guardar_token(path, credentials, reemplazar=False):
    guardar_json_privado(path, json.loads(credentials.to_json()), reemplazar=reemplazar)


def guardar_json_privado(path, data, reemplazar=False):
    """Guarda tokens o informes sensibles de forma privada y atómica."""
    path = ruta_privada(path)
    if path.exists() and not reemplazar:
        raise GoogleSetupError("Ya existe un archivo privado; no se sobrescribió.")
    temporary = None
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, name = tempfile.mkstemp(prefix=".nura-privado-", dir=path.parent)
        temporary = Path(name)
        os.close(fd)
        proteger_archivo(temporary)
        temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        if reemplazar:
            os.replace(temporary, path)
        else:
            # Crear sin sobrescribir otro token que aparezca durante el consentimiento.
            os.link(temporary, path)
    except Exception:
        raise GoogleSetupError("No se pudo guardar el archivo con permisos privados; conserva el original si existe.") from None
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
