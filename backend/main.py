import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

app = FastAPI(title="NURA API", version="0.1.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type"],
)
# Clave efímera para la demo; reiniciar invalida las sesiones anteriores.
SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
security = HTTPBearer(auto_error=False)
PROFILE = {"correo": "demo@nura.com", "nombre": "Mariana López", "rol": "Paciente"}


class LoginRequest(BaseModel):
    correo: str
    password: str


@app.get("/health")
def health():
    return {"status": "ok", "backend": "FastAPI", "proyecto": "NURA"}


@app.post("/login")
def login(datos: LoginRequest):
    if datos.correo != PROFILE["correo"] or datos.password != "demo123":
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    token = jwt.encode(
        {"sub": PROFILE["correo"], "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
        SECRET_KEY, algorithm="HS256",
    )
    return {"access_token": token, "token_type": "bearer"}


@app.get("/perfil")
def perfil(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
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
    return PROFILE
