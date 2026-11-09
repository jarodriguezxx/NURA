"""Authorize NURA with the nutritionist's Google account (OAuth desktop flow).

Run it once from backend/:  .venv/Scripts/python autorizar_drive.py

It opens a browser, asks for the drive.file scope, exchanges the code for a refresh
token, creates (or reuses) the NURA folder in My Drive and prints the four values to
paste into backend/.env:

    GOOGLE_DRIVE_CLIENT_ID=...
    GOOGLE_DRIVE_CLIENT_SECRET=...
    GOOGLE_DRIVE_REFRESH_TOKEN=...
    GOOGLE_DRIVE_ROOT_FOLDER_ID=...

The token belongs to the account that approves it: workshop files are stored in that
person's Drive. Re-run the script whenever Google expires the token (apps in Testing
mode expire it after 7 days).
"""
import os
import sys

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

SCOPE = "https://www.googleapis.com/auth/drive.file"
ROOT_FOLDER_NAME = "NURA"
FOLDER_MIME = "application/vnd.google-apps.folder"


def main() -> int:
    try:
        from google_auth_oauthlib.flow import InstalledAppFlow
        from googleapiclient.discovery import build
    except ImportError:
        print("Falta google-auth-oauthlib. Instala backend/requirements.txt de nuevo.")
        return 1

    client_id = os.getenv("GOOGLE_DRIVE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_DRIVE_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        print("Faltan GOOGLE_DRIVE_CLIENT_ID y GOOGLE_DRIVE_CLIENT_SECRET en backend/.env.")
        print("Crea un ID de cliente OAuth tipo 'Aplicación de escritorio' en Google Cloud")
        print("Console (APIs y servicios > Credenciales) y agrega el alcance")
        print(f"  {SCOPE}")
        print("a la pantalla de consentimiento de OAuth.")
        return 1

    flow = InstalledAppFlow.from_client_config(
        {"installed": {"client_id": client_id, "client_secret": client_secret,
                       "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                       "token_uri": "https://oauth2.googleapis.com/token",
                       "redirect_uris": ["http://localhost"]}},
        scopes=[SCOPE],
    )
    # Local loopback server: the browser redirects to a localhost port we control.
    credentials = flow.run_local_server(port=0, open_browser=True)
    refresh_token = credentials.refresh_token
    if not refresh_token:
        print("Google no devolvió refresh token. Revoke el acceso en")
        print("https://myaccount.google.com/permissions y vuelve a ejecutar el script.")
        return 1

    service = build("drive", "v3", credentials=credentials, cache_discovery=False)
    root = _find_or_create_root(service)

    print()
    print("Autorización correcta. Pega estas líneas en backend/.env:")
    print()
    print(f"GOOGLE_DRIVE_CLIENT_ID={client_id}")
    print(f"GOOGLE_DRIVE_CLIENT_SECRET={client_secret}")
    print(f"GOOGLE_DRIVE_REFRESH_TOKEN={refresh_token}")
    print(f"GOOGLE_DRIVE_ROOT_FOLDER_ID={root}")
    print()
    print(f"Carpeta raíz '{ROOT_FOLDER_NAME}' localizada en el Drive autorizado.")
    return 0


def _find_or_create_root(service) -> str:
    query = (f"name = '{ROOT_FOLDER_NAME}' and 'root' in parents and "
             f"mimeType = '{FOLDER_MIME}' and trashed = false")
    result = service.files().list(q=query, fields="files(id)", pageSize=1).execute()
    files = result.get("files") or []
    if files:
        return files[0]["id"]
    created = service.files().create(
        body={"name": ROOT_FOLDER_NAME, "mimeType": FOLDER_MIME, "parents": ["root"]},
        fields="id").execute()
    return created["id"]


if __name__ == "__main__":
    sys.exit(main())
