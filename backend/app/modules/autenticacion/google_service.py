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
from .service import HASHER, _demo_mode, _public, issue_session, authenticated_user_id
from argon2.exceptions import VerificationError, InvalidHashError

COOKIE = "nura_google_nonce"
COOKIE_PATH = "/"
NONCE_SECONDS = 300


def client_id():
    value = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    return value if value.endswith(".apps.googleusercontent.com") else ""


def require_enabled():
    if _demo_mode() or not client_id():
        raise HTTPException(503, "El acceso con Google todavía no está configurado. Puedes usar tu correo y contraseña.")


def require_origin(request: Request):
    # Only the trusted application may create or consume a browser login challenge.
    origins = {
        origin.strip().rstrip("/")
        for origin in os.getenv("FRONTEND_ORIGINS", os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")).split(",")
        if origin.strip()
    }
    if request.headers.get("origin") not in origins:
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


def google_session(request: Request, response: Response, credential, credentials=None, password=None):
    require_enabled()
    require_origin(request)
    user_id = authenticated_user_id(credentials) if password is not None else None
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
            if user_id is not None:
                account = conn.execute("SELECT id_usuario,nombre,correo,tipo,contrasena FROM public.usuario WHERE id_usuario=%s FOR UPDATE", (user_id,)).fetchone()
                if account is None:
                    raise HTTPException(401, "La sesión ya no está disponible. Inicia sesión nuevamente.")
                try:
                    HASHER.verify(account["contrasena"], password)
                except (VerificationError, InvalidHashError):
                    raise HTTPException(401, "La contraseña de NURA no es correcta.") from None
                if account["correo"].strip().lower() != identity["email"]:
                    raise HTTPException(409, "Elige la cuenta de Google con el mismo correo de tu cuenta NURA.")
                _public(account)
            consumed = conn.execute("DELETE FROM public.google_login_nonce WHERE nonce_hash=%s AND expires_at > now() RETURNING nonce_hash", (_digest(nonce),)).fetchone()
            if not consumed:
                raise HTTPException(401, "La solicitud de Google ya fue utilizada. Intenta de nuevo.")
            if user_id is not None:
                existing_link = conn.execute("SELECT id_usuario,sujeto_proveedor FROM public.cuenta_social WHERE proveedor='google' AND (id_usuario=%s OR sujeto_proveedor=%s)", (user_id, identity["subject"])).fetchall()
                if any(link["id_usuario"] != user_id or link["sujeto_proveedor"] != identity["subject"] for link in existing_link):
                    raise HTTPException(409, "Esta cuenta ya tiene otra vinculación con Google. No se modificó ninguna cuenta.")
                conn.execute("INSERT INTO public.cuenta_social (id_usuario,proveedor,sujeto_proveedor) VALUES (%s,'google',%s) ON CONFLICT (id_usuario,proveedor) DO NOTHING", (user_id, identity["subject"]))
                response.delete_cookie(COOKIE, path=COOKIE_PATH, secure=request.url.scheme == "https", httponly=True, samesite="strict")
                response.headers["Cache-Control"] = "no-store"
                return {"linked": True}
            row = conn.execute(
                "SELECT u.id_usuario, u.nombre, u.correo, u.tipo FROM public.cuenta_social s JOIN public.usuario u ON u.id_usuario=s.id_usuario WHERE s.proveedor='google' AND s.sujeto_proveedor=%s",
                (identity["subject"],),
            ).fetchone()
            if row is None:
                existing = conn.execute("SELECT 1 FROM public.usuario WHERE lower(correo)=%s", (identity["email"],)).fetchone()
                if existing:
                    raise HTTPException(409, "Ese correo ya tiene una cuenta NURA. Inicia sesión con tu contraseña y vincula Google desde tu perfil, en Cuentas conectadas.")
                # Google-only accounts have no usable local password; keep the existing NOT NULL schema.
                password_hash = HASHER.hash(secrets.token_urlsafe(64))
                row = conn.execute(
                    "INSERT INTO public.usuario (nombre, correo, contrasena, tipo, creada_con_google) VALUES (%s,%s,%s,'Paciente',true) RETURNING id_usuario,nombre,correo,tipo",
                    (identity["name"], identity["email"], password_hash),
                ).fetchone()
                conn.execute("INSERT INTO public.cuenta_social (id_usuario,proveedor,sujeto_proveedor) VALUES (%s,'google',%s)", (row["id_usuario"], identity["subject"]))
            _public(row)
    except UniqueViolation:
        raise HTTPException(409, "La cuenta ya está registrada. Vuelve a intentar el acceso con Google.") from None
    response.delete_cookie(COOKIE, path=COOKIE_PATH, secure=request.url.scheme == "https", httponly=True, samesite="strict")
    response.headers["Cache-Control"] = "no-store"
    return issue_session(row["id_usuario"], request=request, response=response)


def link_status(credentials, response):
    require_enabled()
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        if not conn.execute("SELECT 1 FROM public.usuario WHERE id_usuario=%s", (user_id,)).fetchone():
            raise HTTPException(401, "Sesión inválida o expirada")
        linked = conn.execute("SELECT 1 FROM public.cuenta_social WHERE id_usuario=%s AND proveedor='google'", (user_id,)).fetchone()
    response.headers["Cache-Control"] = "no-store"
    return {"linked": bool(linked)}


def verified_deletion_identity(request: Request, credential, expected_email):
    """Confirm a destructive action with a fresh, single-use Google identity.

    Only verifies; the caller consumes the nonce inside the destructive transaction."""
    require_enabled()
    require_origin(request)
    nonce = request.cookies.get(COOKIE, "")
    if not nonce or len(nonce) > 128:
        raise HTTPException(401, "La solicitud de Google venció. Pulsa el botón e intenta de nuevo.")
    with connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM public.google_login_nonce WHERE nonce_hash=%s AND expires_at > now()",
            (_digest(nonce),)).fetchone()
    if not exists:
        raise HTTPException(401, "La solicitud de Google venció o ya fue utilizada. Intenta de nuevo.")
    identity = verified_claims(credential, nonce)
    if identity["email"] != expected_email:
        raise HTTPException(409, "Elige la cuenta de Google con el mismo correo de tu cuenta NURA.")
    return identity
