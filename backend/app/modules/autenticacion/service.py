import os
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from psycopg.errors import UniqueViolation
from .database import connection

SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_TTL = 3600
security = HTTPBearer(auto_error=False)
HASHER = PasswordHasher()
DUMMY_HASH = HASHER.hash(secrets.token_urlsafe(32))


def _demo_mode():
    mode = os.getenv("AUTH_MODE", "postgres")
    if mode not in ("demo", "postgres"):
        raise HTTPException(503, "Configuración de autenticación inválida.")
    return mode == "demo"


def _public(row):
    roles = {"paciente": "Paciente", "nutrióloga": "Nutrióloga", "nutriologo": "Nutrióloga",
             "nutricionista": "Nutrióloga", "nutriólogo": "Nutrióloga", "nutriologa": "Nutrióloga",
             "psicóloga": "Psicóloga", "psicólogo": "Psicóloga", "psicologo": "Psicóloga", "psicologa": "Psicóloga"}
    role = roles.get(row["tipo"].strip().lower())
    if role is None:
        raise HTTPException(403, "La cuenta no tiene un rol habilitado.")
    return {"nombre": row["nombre"], "correo": row["correo"], "rol": role}


def register_user(nombre, correo, password):
    if _demo_mode():
        raise HTTPException(503, "El registro requiere activar PostgreSQL en el backend.")
    password_hash = HASHER.hash(password)
    try:
        with connection() as conn:
            row = conn.execute(
                "INSERT INTO public.usuario (nombre, correo, contrasena, tipo) VALUES (%s, %s, %s, %s) RETURNING nombre, correo, tipo",
                (nombre.strip(), str(correo).strip().lower(), password_hash, "Paciente"),
            ).fetchone()
    except UniqueViolation:
        raise HTTPException(409, "Ya existe una cuenta con ese correo electrónico.") from None
    return _public(row)


def create_session(correo: str, password: str):
    correo = correo.strip().lower()
    if _demo_mode():
        from .demo import create_session as demo_login
        return demo_login(correo, password)
    with connection() as conn:
        row = conn.execute(
            "SELECT id_usuario, nombre, correo, tipo, contrasena FROM public.usuario WHERE lower(correo) = %s",
            (correo,),
        ).fetchone()
        try:
            HASHER.verify(row["contrasena"] if row else DUMMY_HASH, password)
        except (VerificationError, InvalidHashError):
            raise HTTPException(401, "Credenciales incorrectas") from None
        if row is None:
            raise HTTPException(401, "Credenciales incorrectas")
        _public(row)
        if HASHER.check_needs_rehash(row["contrasena"]):
            conn.execute("UPDATE public.usuario SET contrasena = %s WHERE id_usuario = %s",
                         (HASHER.hash(password), row["id_usuario"]))
    return issue_session(row["id_usuario"])


def issue_session(user_id):
    token = jwt.encode({"sub": str(user_id),
                        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)},
                       SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}



def authenticated_profile(credentials: HTTPAuthorizationCredentials | None):
    if _demo_mode():
        from .demo import authenticated_profile as demo_profile
        return demo_profile(credentials)
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        row = conn.execute("SELECT nombre, correo, tipo FROM public.usuario WHERE id_usuario = %s", (user_id,)).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    return _public(row)


def authenticated_user_id(credentials):
    try:
        if credentials is None:
            raise jwt.InvalidTokenError()
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"],
                             options={"require": ["exp", "sub"]})
        user_id = int(payload["sub"])
        if user_id <= 0:
            raise ValueError()
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError):
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"}) from None
    return user_id
