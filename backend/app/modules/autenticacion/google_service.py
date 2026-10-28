"""Google Identity Services: verify signed ID tokens on the server, never trust client profiles."""
import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, Request, Response
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from psycopg.errors import UniqueViolation
from pydantic import EmailStr, TypeAdapter, ValidationError
from .database import connection
from .service import HASHER, _demo_mode, _public, issue_session

COOKIE = "nura_google_nonce"
COOKIE_PATH = "/auth/google"
NONCE_SECONDS = 300


def client_id():
    value = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    return value if value.endswith(".apps.googleusercontent.com") else ""


def require_enabled():
    if _demo_mode() or not client_id():
        raise HTTPException(503, "El acceso con Google todavía no está configurado. Puedes usar tu correo y contraseña.")


def require_origin(request: Request):
    # Only the trusted application may create or consume a browser login challenge.
    origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").rstrip("/")
    if request.headers.get("origin") != origin:
        raise HTTPException(403, "La solicitud de Google no proviene de NURA.")


def _digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def challenge(request: Request, response: Response):
    require_enabled()
    require_origin(request)
    nonce = secrets.token_urlsafe(32)
    with connection() as conn:
        conn.execute("DELETE FROM public.google_login_nonce WHERE expires_at <= now()")
        conn.execute("INSERT INTO public.google_login_nonce (nonce_hash, expires_at) VALUES (%s, %s)",
                     (_digest(nonce), datetime.now(timezone.utc) + timedelta(seconds=NONCE_SECONDS)))
    response.set_cookie(COOKIE, nonce, max_age=NONCE_SECONDS, httponly=True,
                        secure=request.url.scheme == "https", samesite="strict", path=COOKIE_PATH)
    response.headers["Cache-Control"] = "no-store"
    return {"nonce": nonce, "expires_in": NONCE_SECONDS}


class BoundedGoogleRequest(GoogleRequest):
    def __call__(self, *args, **kwargs):
        kwargs["timeout"] = 8
        return super().__call__(*args, **kwargs)


def verified_claims(credential, nonce):
    try:
        # google-auth validates Google signatures, audience, issuer and token lifetime.
        claims = id_token.verify_oauth2_token(credential, BoundedGoogleRequest(), audience=client_id())
    except TransportError:
        raise HTTPException(503, "No se pudo consultar a Google. Intenta de nuevo en unos momentos.") from None
    except (ValueError, GoogleAuthError):
        raise HTTPException(401, "Google no pudo verificar tu acceso. Intenta de nuevo.") from None
    if not isinstance(claims.get("nonce"), str) or not secrets.compare_digest(claims["nonce"], nonce):
        raise HTTPException(401, "La solicitud de Google no coincide. Intenta de nuevo.")
    if claims.get("email_verified") is not True:
        raise HTTPException(401, "Google debe verificar tu correo antes de crear la cuenta.")
    try:
        email = str(TypeAdapter(EmailStr).validate_python(claims.get("email"))).lower()
    except ValidationError:
        raise HTTPException(401, "Google no proporcionó un correo válido.") from None
    # Third-party Google emails may have changed owners; require Google authority for registration.
    if not email.endswith("@gmail.com") and not claims.get("hd"):
        raise HTTPException(403, "Para este correo utiliza el registro con contraseña. Google debe administrar el correo para usar este acceso.")
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject or len(subject) > 255 or len(email) > 100:
        raise HTTPException(422, "La cuenta de Google no es compatible con los datos de NURA.")
    name = str(claims.get("name") or email.split("@")[0]).strip()[:100]
    return {"subject": subject, "email": email, "name": name or "Paciente"}


def google_session(request: Request, response: Response, credential):
    require_enabled()
    require_origin(request)
    nonce = request.cookies.get(COOKIE, "")
    if not nonce or len(nonce) > 128:
        raise HTTPException(401, "La solicitud de Google venció. Pulsa el botón e intenta de nuevo.")
    with connection() as conn:
        exists = conn.execute("SELECT 1 FROM public.google_login_nonce WHERE nonce_hash=%s AND expires_at > now()", (_digest(nonce),)).fetchone()
    if not exists:
        raise HTTPException(401, "La solicitud de Google venció o ya fue utilizada. Intenta de nuevo.")
    identity = verified_claims(credential, nonce)
    try:
        with connection() as conn:
            consumed = conn.execute("DELETE FROM public.google_login_nonce WHERE nonce_hash=%s AND expires_at > now() RETURNING nonce_hash", (_digest(nonce),)).fetchone()
            if not consumed:
                raise HTTPException(401, "La solicitud de Google ya fue utilizada. Intenta de nuevo.")
            row = conn.execute(
                "SELECT u.id_usuario, u.nombre, u.correo, u.tipo FROM public.cuenta_social s JOIN public.usuario u ON u.id_usuario=s.id_usuario WHERE s.proveedor='google' AND s.sujeto_proveedor=%s",
                (identity["subject"],),
            ).fetchone()
            if row is None:
                existing = conn.execute("SELECT 1 FROM public.usuario WHERE lower(correo)=%s", (identity["email"],)).fetchone()
                if existing:
                    raise HTTPException(409, "Ese correo ya tiene una cuenta NURA. Inicia sesión con tu contraseña; la vinculación con Google requiere un paso adicional y todavía no está disponible.")
                # Google-only accounts have no usable local password; keep the existing NOT NULL schema.
                password_hash = HASHER.hash(secrets.token_urlsafe(64))
                row = conn.execute(
                    "INSERT INTO public.usuario (nombre, correo, contrasena, tipo) VALUES (%s,%s,%s,'Paciente') RETURNING id_usuario,nombre,correo,tipo",
                    (identity["name"], identity["email"], password_hash),
                ).fetchone()
                conn.execute("INSERT INTO public.cuenta_social (id_usuario,proveedor,sujeto_proveedor) VALUES (%s,'google',%s)", (row["id_usuario"], identity["subject"]))
            _public(row)
    except UniqueViolation:
        raise HTTPException(409, "La cuenta ya está registrada. Vuelve a intentar el acceso con Google.") from None
    response.delete_cookie(COOKIE, path=COOKIE_PATH, secure=request.url.scheme == "https", httponly=True, samesite="strict")
    response.headers["Cache-Control"] = "no-store"
    return issue_session(row["id_usuario"])
