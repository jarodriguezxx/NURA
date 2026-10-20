import os
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_TTL = 3600
security = HTTPBearer(auto_error=False)
PROFILE = {"correo": "demo@nura.com", "nombre": "Mariana López", "rol": "Paciente"}

def create_session(correo: str, password: str):
    # Public local-demo credentials; replace with persistent users and password hashes before production.
    if correo != PROFILE["correo"] or not secrets.compare_digest(password.encode(), b"demo123"):
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    token = jwt.encode({"sub": PROFILE["correo"],
                        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)},
                       SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}

def authenticated_profile(credentials: HTTPAuthorizationCredentials | None):
    try:
        if credentials is None:
            raise jwt.InvalidTokenError()
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"],
                             options={"require": ["exp", "sub"]})
        if payload["sub"] != PROFILE["correo"]:
            raise jwt.InvalidTokenError()
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Sesión inválida o expirada",
                            headers={"WWW-Authenticate": "Bearer"}) from None
    return PROFILE.copy()
