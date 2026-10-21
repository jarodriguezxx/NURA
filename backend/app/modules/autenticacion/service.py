import os
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_TTL = 3600
security = HTTPBearer(auto_error=False)
PASSWORD = "demo123"  # Public local-demo credential; replace with persistent users and password hashes before production.
PROFILES = (
    {"correo": "demo@nura.com", "nombre": "Mariana López", "rol": "Paciente"},
    {"correo": "nutriologa@nura.com", "nombre": "Andrea Ruiz", "rol": "Nutrióloga"},
    {"correo": "psicologa@nura.com", "nombre": "Valeria Ortiz", "rol": "Psicóloga"},
)


def _profile(correo: str):
    return next((profile for profile in PROFILES if profile["correo"] == correo), None)


def create_session(correo: str, password: str):
    # Public local-demo credentials; replace with persistent users and password hashes before production.
    profile = _profile(correo)
    if profile is None or not secrets.compare_digest(password.encode(), PASSWORD.encode()):
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    token = jwt.encode({"sub": profile["correo"],
                        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)},
                       SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}


def authenticated_profile(credentials: HTTPAuthorizationCredentials | None):
    try:
        if credentials is None:
            raise jwt.InvalidTokenError()
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"],
                             options={"require": ["exp", "sub"]})
        profile = _profile(payload["sub"])
        if profile is None:
            raise jwt.InvalidTokenError()
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Sesión inválida o expirada",
                            headers={"WWW-Authenticate": "Bearer"}) from None
    return profile.copy()
