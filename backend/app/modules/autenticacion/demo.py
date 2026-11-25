import os
import secrets
import time
from threading import Lock
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_TTL = 300
_sessions = {}
_sessions_lock = Lock()
security = HTTPBearer(auto_error=False)
PASSWORD = "demo123"  # Public local-demo credential; replace with persistent users and password hashes before production.
PROFILES = (
    {"correo": "demo@nura.com", "nombre": "Mariana López", "rol": "Paciente"},
    {"correo": "nutriologa@nura.com", "nombre": "Andrea Ruiz", "rol": "Nutrióloga"},
    {"correo": "psicologa@nura.com", "nombre": "Valeria Ortiz", "rol": "Psicóloga"},
)


def _profile(correo: str):
    return next((profile for profile in PROFILES if profile["correo"] == correo), None)


def create_session(correo: str, password: str, request=None, response=None):
    # Public local-demo credentials; replace with persistent users and password hashes before production.
    profile = _profile(correo)
    if profile is None or not secrets.compare_digest(password.encode(), PASSWORD.encode()):
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    cookie = secrets.token_urlsafe(32)
    with _sessions_lock:
        _sessions[cookie] = {"profile": profile, "last_activity": time.time()}
    if response is not None and request is not None:
        from .session_cookie import set_session_cookie
        set_session_cookie(response, request, cookie)
    token = jwt.encode({"sub": profile["correo"], "sid": cookie,
                        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)},
                       SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}


def restore_session(cookie, request, response):
    from .session_cookie import SESSION_MAX_AGE, set_session_cookie
    with _sessions_lock:
        session = _sessions.get(cookie)
        if not session or time.time() - session["last_activity"] >= SESSION_MAX_AGE:
            _sessions.pop(cookie, None)
            response.delete_cookie("nura_session", path="/", httponly=True, samesite="lax")
            raise HTTPException(401, "Sesión inválida o expirada")
        session["last_activity"] = time.time()
    set_session_cookie(response, request, cookie)
    token = jwt.encode({"sub": session["profile"]["correo"], "sid": cookie,
                        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)},
                       SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}


def revoke_session(cookie):
    with _sessions_lock:
        _sessions.pop(cookie, None)


def authenticated_profile(credentials: HTTPAuthorizationCredentials | None):
    try:
        if credentials is None:
            raise jwt.InvalidTokenError()
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"],
                             options={"require": ["exp", "sub"]})
        profile = _profile(payload["sub"])
        if profile is None:
            raise jwt.InvalidTokenError()
        with _sessions_lock:
            session = _sessions.get(payload.get("sid"))
            if not session or time.time() - session["last_activity"] >= TOKEN_TTL:
                _sessions.pop(payload.get("sid"), None)
                raise jwt.InvalidTokenError()
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Sesión inválida o expirada",
                            headers={"WWW-Authenticate": "Bearer"}) from None
    return profile.copy()
