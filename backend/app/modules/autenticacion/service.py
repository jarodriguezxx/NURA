import os
import re
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from psycopg.errors import UniqueViolation
from .database import connection

SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_TTL = 3600
security = HTTPBearer(auto_error=False)
HASHER = PasswordHasher()
DUMMY_HASH = HASHER.hash(secrets.token_urlsafe(32))
AVATAR_TYPES = ("image/png", "image/jpeg", "image/webp")
AVATAR_MAX_BYTES = 6 * 1024 * 1024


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


_PROFILE_COLUMNS = ("u.nombre, u.correo, u.tipo, u.ocupacion, u.descripcion, u.creada_con_google, "
                    "u.pseudonimo, u.usar_pseudonimo, u.metas, u.telefono, "
                    "EXISTS (SELECT 1 FROM public.usuario_avatar a WHERE a.id_usuario = u.id_usuario) AS tiene_avatar, "
                    "EXISTS (SELECT 1 FROM public.cuenta_social s WHERE s.id_usuario = u.id_usuario AND s.proveedor = 'google') AS vinculada")


def _complete(row):
    data = _public(row)
    metas = [line for line in (row.get("metas") or "").split("\n") if line]
    data.update(ocupacion=row["ocupacion"] or "", descripcion=row["descripcion"] or "",
                creada_con_google=bool(row["creada_con_google"]), vinculada=bool(row["vinculada"]),
                pseudonimo=row["pseudonimo"] or "", usar_pseudonimo=bool(row["usar_pseudonimo"]),
                metas=metas, telefono=row["telefono"] or "",
                tiene_avatar=bool(row.get("tiene_avatar")))
    return data


def _clear(value, limit):
    # Collapse spacing inside each line but keep the author's line breaks.
    value = "\n".join(" ".join(line.split()) for line in (value or "").split("\n"))
    return value[:limit] or None


def _telefono(value):
    telefono = (value or "").strip()
    if not telefono:
        return ""
    if not re.fullmatch(r"[0-9+()\-\s]{7,20}", telefono):
        raise HTTPException(422, "Escribe un teléfono válido de 7 a 20 caracteres (números, espacios, +, - o paréntesis).")
    return telefono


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
        row = conn.execute("SELECT %s FROM public.usuario u WHERE u.id_usuario = %%s" % _PROFILE_COLUMNS,
                           (user_id,)).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    return _complete(row)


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


def update_profile(credentials, datos):
    if _demo_mode():
        raise HTTPException(503, "La actualización de perfil requiere activar PostgreSQL en el backend.")
    user_id = authenticated_user_id(credentials)
    nombre = " ".join(datos.nombre.split())
    if not 2 <= len(nombre) <= 120:
        raise HTTPException(422, "Escribe un nombre de entre 2 y 120 caracteres.")
    metas = datos.metas
    if metas is not None:
        metas = [meta[:120] for meta in (meta.strip() for meta in metas) if meta]
        if len(metas) > 5 or any(len(meta) > 120 for meta in metas):
            raise HTTPException(422, "Elige hasta cinco metas de máximo 120 caracteres cada una.")
        metas = "\n".join(metas)
    if datos.telefono is not None:
        telefono = _telefono(datos.telefono) or None
    else:
        telefono = None  # keep the stored value; resolved below.
    if datos.pseudonimo is not None:
        pseudonimo = datos.pseudonimo[:32].strip() or None
    else:
        pseudonimo = None  # keep the stored value; resolved below.
    # Fields not sent keep their stored value, so narrower clients cannot erase data by omission.
    with connection() as conn:
        previos = conn.execute(
            "SELECT pseudonimo, usar_pseudonimo, metas, telefono FROM public.usuario WHERE id_usuario=%s",
            (user_id,)).fetchone()
        if previos is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        pseudonimo = pseudonimo if datos.pseudonimo is not None else previos["pseudonimo"]
        row = conn.execute(
            "UPDATE public.usuario SET nombre=%s, ocupacion=%s, descripcion=%s, "
            "pseudonimo=%s, usar_pseudonimo=%s, metas=%s, telefono=%s WHERE id_usuario=%s RETURNING id_usuario",
            (nombre, _clear(datos.ocupacion, 80), _clear(datos.descripcion, 500),
             pseudonimo,
             previos["usar_pseudonimo"] if datos.usar_pseudonimo is None else bool(datos.usar_pseudonimo),
             metas if metas is not None else (previos["metas"] or ""),
             telefono if datos.telefono is not None else (previos["telefono"] or ""),
             user_id),
        ).fetchone()
        if row is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        fresh = conn.execute("SELECT %s FROM public.usuario u WHERE u.id_usuario = %%s" % _PROFILE_COLUMNS,
                             (user_id,)).fetchone()
    return _complete(fresh)


def change_password(credentials, datos):
    if _demo_mode():
        raise HTTPException(503, "El cambio de contraseña requiere activar PostgreSQL en el backend.")
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        row = conn.execute("SELECT contrasena FROM public.usuario WHERE id_usuario=%s", (user_id,)).fetchone()
        if row is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        try:
            HASHER.verify(row["contrasena"], datos.contrasena_actual)
        except (VerificationError, InvalidHashError):
            raise HTTPException(401, "La contraseña actual no es correcta.") from None
        conn.execute("UPDATE public.usuario SET contrasena=%s WHERE id_usuario=%s",
                     (HASHER.hash(datos.contrasena), user_id))
    return {"mensaje": "Tu contraseña se actualizó."}


def set_avatar(credentials, upload):
    if _demo_mode():
        raise HTTPException(503, "La foto de perfil requiere activar PostgreSQL en el backend.")
    user_id = authenticated_user_id(credentials)
    if (upload.content_type or "").lower() not in AVATAR_TYPES:
        raise HTTPException(415, "Elige una imagen PNG, JPG o WebP.")
    data = upload.file.read()
    if not data:
        raise HTTPException(422, "La imagen está vacía. Elige otra foto.")
    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(413, "La imagen no debe superar 6 MB. Reduce su tamaño o guarda una versión más ligera.")
    with connection() as conn:
        exists = conn.execute("SELECT 1 FROM public.usuario WHERE id_usuario=%s", (user_id,)).fetchone()
        if exists is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        conn.execute(
            "INSERT INTO public.usuario_avatar (id_usuario, imagen, content_type) VALUES (%s, %s, %s) "
            "ON CONFLICT (id_usuario) DO UPDATE SET imagen=EXCLUDED.imagen, content_type=EXCLUDED.content_type, actualizada=now()",
            (user_id, data, upload.content_type.lower()))
    # The upload content is already stored; close the temporary file early.
    upload.file.close()
    return {"tiene_avatar": True, "bytes": len(data)}


def avatar_response(credentials):
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        row = conn.execute(
            "SELECT avatar.imagen, avatar.content_type FROM public.usuario_avatar avatar "
            "WHERE avatar.id_usuario=%s AND EXISTS (SELECT 1 FROM public.usuario u WHERE u.id_usuario=%s)",
            (user_id, user_id)).fetchone()
    if row is None:
        raise HTTPException(404, "Este perfil todavía no tiene foto.")
    return Response(content=row["imagen"], media_type=row["content_type"], headers={"Cache-Control": "no-store"})


def remove_avatar(credentials, response):
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        conn.execute("DELETE FROM public.usuario_avatar avatar WHERE avatar.id_usuario=%s", (user_id,))
    response.headers["Cache-Control"] = "no-store"
    return {"tiene_avatar": False}


def delete_account(credentials, request, response, datos):
    if _demo_mode():
        raise HTTPException(503, "La eliminación de cuenta requiere activar PostgreSQL en el backend.")
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        row = conn.execute("SELECT correo, contrasena FROM public.usuario WHERE id_usuario=%s", (user_id,)).fetchone()
        linked = conn.execute("SELECT 1 FROM public.cuenta_social WHERE id_usuario=%s AND proveedor='google'",
                              (user_id,)).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    nonce = None
    if datos.contrasena is not None:
        try:
            HASHER.verify(row["contrasena"], datos.contrasena)
        except (VerificationError, InvalidHashError):
            raise HTTPException(401, "La contraseña de NURA no es correcta.") from None
    elif datos.credential is not None:
        if not linked:
            raise HTTPException(400, "Tu cuenta usa contraseña. Confírmala con tu contraseña de NURA.")
        from .google_service import COOKIE, verified_deletion_identity, _digest
        verified_deletion_identity(request, datos.credential, row["correo"].strip().lower())
        nonce = request.cookies.get(COOKIE, "")
    else:
        raise HTTPException(400, "Confirma tu contraseña antes de eliminar tu cuenta.")
    # The nonce is consumed in the same transaction as the deletion; cuenta_social
    # and usuario_avatar fall behind by ON DELETE CASCADE.
    with connection() as conn:
        if nonce:
            consumed = conn.execute(
                "DELETE FROM public.google_login_nonce WHERE nonce_hash=%s AND expires_at > now() RETURNING nonce_hash",
                (_digest(nonce),)).fetchone()
            if not consumed:
                raise HTTPException(401, "La solicitud de Google ya fue utilizada. Intenta de nuevo.")
        conn.execute("DELETE FROM public.usuario WHERE id_usuario=%s", (user_id,))
    response.headers["Cache-Control"] = "no-store"
    return {"eliminada": True}
