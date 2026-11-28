from app.upload_limits import upload_limit
import os
import re
import secrets
import time
from datetime import datetime, timedelta, timezone
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from psycopg.errors import UniqueViolation
from .database import connection

SECRET_KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_TTL = 300
security = HTTPBearer(auto_error=False)
HASHER = PasswordHasher()
DUMMY_HASH = HASHER.hash(secrets.token_urlsafe(32))
AVATAR_TYPES = ("image/png", "image/jpeg", "image/webp")
AVATAR_MAX_BYTES = upload_limit(6)
ADMIN_ROLE = "Admin"
SPECIALIST_ROLES = ("Nutrióloga", "Psicóloga")
SPECIALIST_TIPOS = ("nutrióloga", "psicóloga")


def _demo_mode():
    mode = os.getenv("AUTH_MODE", "postgres")
    if mode not in ("demo", "postgres"):
        raise HTTPException(503, "Configuración de autenticación inválida.")
    return mode == "demo"


_ROLES = {"paciente": "Paciente", "nutrióloga": "Nutrióloga", "nutriologo": "Nutrióloga",
          "nutricionista": "Nutrióloga", "nutriólogo": "Nutrióloga", "nutriologa": "Nutrióloga",
          "psicóloga": "Psicóloga", "psicólogo": "Psicóloga", "psicologo": "Psicóloga", "psicologa": "Psicóloga"}


def _rol_por_tipo(tipo):
    rol = _ROLES.get(str(tipo).strip().lower())
    if rol is None:
        raise HTTPException(403, "La cuenta no tiene un rol habilitado.")
    return rol


def _public(row):
    return {"nombre": row["nombre"], "correo": row["correo"], "rol": _rol_por_tipo(row["tipo"])}


def _public_admin(row):
    return {"nombre": row["nombre"], "correo": row["correo"], "rol": ADMIN_ROLE}


_SPECIALIST_COLUMNS = (
    "u.id_usuario, u.nombre, u.correo, u.tipo, u.ocupacion, u.creada_con_google, u.must_change_password, "
    "e.cedula_profesional, e.telefono, e.descripcion, e.estado, "
    "EXISTS (SELECT 1 FROM public.usuario_avatar a WHERE a.id_usuario = u.id_usuario) AS tiene_avatar, "
    "EXISTS (SELECT 1 FROM public.cuenta_social s WHERE s.id_usuario = u.id_usuario AND s.proveedor = 'google') AS vinculada"
)

_PROFILE_COLUMNS = (
    "u.nombre, u.correo, u.tipo, u.ocupacion, u.descripcion, u.creada_con_google, "
    "u.pseudonimo, u.usar_pseudonimo, u.metas, u.telefono, u.must_change_password, "
    "EXISTS (SELECT 1 FROM public.usuario_avatar a WHERE a.id_usuario = u.id_usuario) AS tiene_avatar, "
    "EXISTS (SELECT 1 FROM public.cuenta_social s WHERE s.id_usuario = u.id_usuario AND s.proveedor = 'google') AS vinculada, "
    "EXISTS (SELECT 1 FROM public.especialistas e WHERE e.id_usuario = u.id_usuario AND e.estado = true) AS activo"
)


def _complete(row):
    data = _public(row)
    metas = [line for line in (row.get("metas") or "").split("\n") if line]
    data.update(ocupacion=row["ocupacion"] or "", descripcion=row["descripcion"] or "",
                creada_con_google=bool(row["creada_con_google"]), vinculada=bool(row["vinculada"]),
                pseudonimo=row["pseudonimo"] or "", usar_pseudonimo=bool(row["usar_pseudonimo"]),
                metas=metas, telefono=row["telefono"] or "",
                must_change_password=bool(row["must_change_password"]), tiene_avatar=bool(row.get("tiene_avatar")))
    return data


def _complete_specialist(row):
    data = _public(row)
    data.update(ocupacion=row["ocupacion"] or "", descripcion=row["descripcion"] or "",
                telefono=row["telefono"] or "", cedula_profesional=row["cedula_profesional"] or "",
                creada_con_google=bool(row["creada_con_google"]), vinculada=bool(row.get("vinculada")),
                must_change_password=bool(row["must_change_password"]), tiene_avatar=bool(row.get("tiene_avatar")),
                activo=bool(row.get("estado")))
    return data


def _clear(value, limit):
    # Collapse spacing inside each line but keep the author's line breaks.
    value = "\n".join(" ".join(line.split()) for line in (value or "").split("\n"))
    return value[:limit] or None


TELEFONO_MSJ = "Escribe un teléfono celular de 10 dígitos (por ejemplo: 81-1234-5678)."


def _telefono_digits(value):
    """Deja solo dígitos y descarta el prefijo nacional +52/52 cuando acompaña a los 10 dígitos."""
    digitos = re.sub(r"\D", "", value or "")
    if len(digitos) == 12 and digitos.startswith("52"):
        digitos = digitos[2:]
    return digitos


def _telefono(value):
    """Normaliza a 10 dígitos exactos; rechaza cualquier otra longitud."""
    digitos = _telefono_digits(value)
    if len(digitos) != 10:
        raise HTTPException(422, TELEFONO_MSJ)
    return digitos


def _telefono_opcional(value):
    """Acepta vacío (borra el dato) y normaliza si trae contenido."""
    if not (value or "").strip():
        return ""
    return _telefono(value)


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


def _password_matches(stored_hash, password):
    try:
        return HASHER.verify(stored_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def _admin_account(conn, correo):
    return conn.execute(
        "SELECT id_admin, contrasena FROM public.admins WHERE lower(correo) = %s",
        (correo,),
    ).fetchone()


def create_session(correo: str, password: str, request=None, response=None):
    correo = correo.strip().lower()
    if _demo_mode():
        from .demo import create_session as demo_login
        return demo_login(correo, password, request=request, response=response)
    with connection() as conn:
        row = conn.execute(
            "SELECT id_usuario, nombre, correo, tipo, contrasena FROM public.usuario WHERE lower(correo) = %s",
            (correo,),
        ).fetchone()
        if row and _password_matches(row["contrasena"], password):
            role = _public(row)["rol"]
            if HASHER.check_needs_rehash(row["contrasena"]):
                conn.execute("UPDATE public.usuario SET contrasena = %s WHERE id_usuario = %s",
                             (HASHER.hash(password), row["id_usuario"]))
            return issue_session(row["id_usuario"], role, request=request, response=response)

        # Older local databases can authenticate users before the admin migration.
        has_admins = conn.execute("SELECT to_regclass('public.admins') IS NOT NULL AS present").fetchone()["present"]
        admin = _admin_account(conn, correo) if has_admins else None
        if _password_matches(admin["contrasena"] if admin else DUMMY_HASH, password) and admin:
            return issue_session(admin["id_admin"], ADMIN_ROLE, request=request, response=response)
    raise HTTPException(401, "Credenciales incorrectas")


def create_admin_session(correo: str, password: str, request=None, response=None):
    if _demo_mode():
        raise HTTPException(503, "La sesión de administrador requiere activar PostgreSQL en el backend.")
    correo = str(correo).strip().lower()
    with connection() as conn:
        row = _admin_account(conn, correo)
    if not row or not _password_matches(row["contrasena"], password):
        raise HTTPException(401, "Credenciales incorrectas")
    return issue_session(row["id_admin"], ADMIN_ROLE, request=request, response=response)


def issue_session(user_id, rol=None, request=None, response=None):
    if rol is None:
        with connection() as conn:
            row = conn.execute("SELECT tipo FROM public.usuario WHERE id_usuario = %s", (user_id,)).fetchone()
        rol = _rol_por_tipo(row["tipo"]) if row is not None else "Paciente"
    claims = {"sub": str(user_id), "iat": time.time(),
                        "rol": rol,
                        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)}
    if request is not None and response is not None:
        import hashlib
        import uuid
        from .session_cookie import set_session_cookie
        cookie = secrets.token_urlsafe(32)
        session_id = uuid.uuid4()
        claims["sid"] = str(session_id)
        with connection() as conn:
            conn.execute(
                "INSERT INTO public.auth_session(session_id,cookie_hash,account_type,account_id) "
                "VALUES (%s,%s,%s,%s)",
                (session_id, hashlib.sha256(cookie.encode()).hexdigest(),
                 "admin" if rol == ADMIN_ROLE else "usuario", int(user_id)),
            )
        set_session_cookie(response, request, cookie)
    token = jwt.encode(claims, SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}


def restore_session(cookie: str | None, request, response):
    import hashlib
    import uuid
    from .session_cookie import COOKIE_NAME, SESSION_MAX_AGE, set_session_cookie
    if _demo_mode():
        from .demo import restore_session as demo_restore
        return demo_restore(cookie, request, response)
    if not cookie:
        raise HTTPException(401, "Sesión inválida o expirada")
    digest = hashlib.sha256(cookie.encode()).hexdigest()
    now = datetime.now(timezone.utc)
    with connection() as conn:
        row = conn.execute(
            "SELECT session_id, account_type, account_id, last_activity_at FROM public.auth_session "
            "WHERE cookie_hash=%s AND revoked_at IS NULL FOR UPDATE", (digest,),
        ).fetchone()
        if row is None or (now - row["last_activity_at"]).total_seconds() >= SESSION_MAX_AGE:
            if row is not None:
                conn.execute("UPDATE public.auth_session SET revoked_at=%s WHERE session_id=%s", (now, row["session_id"]))
            response.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax")
            raise HTTPException(401, "Sesión inválida o expirada")
        conn.execute("UPDATE public.auth_session SET last_activity_at=%s WHERE session_id=%s", (now, row["session_id"]))
    set_session_cookie(response, request, cookie)
    token = _encode_session_token(row["account_id"], row["account_type"], row["session_id"])
    return {"access_token": token, "token_type": "bearer", "expires_in": TOKEN_TTL}


def _encode_session_token(account_id, account_type, session_id):
    role = ADMIN_ROLE if account_type == "admin" else None
    if role is None:
        with connection() as conn:
            row = conn.execute("SELECT tipo FROM public.usuario WHERE id_usuario=%s", (account_id,)).fetchone()
        role = _rol_por_tipo(row["tipo"]) if row else "Paciente"
    return jwt.encode({"sub": str(account_id), "iat": time.time(), "rol": role, "sid": str(session_id),
                       "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL)},
                      SECRET_KEY, algorithm="HS256")


def logout_session(cookie: str | None, response, request):
    from .session_cookie import COOKIE_NAME, clear_session_cookie
    if cookie and not _demo_mode():
        import hashlib
        with connection() as conn:
            conn.execute("UPDATE public.auth_session SET revoked_at=%s WHERE cookie_hash=%s AND revoked_at IS NULL",
                         (datetime.now(timezone.utc), hashlib.sha256(cookie.encode()).hexdigest()))
    elif _demo_mode():
        from .demo import revoke_session
        revoke_session(cookie)
    clear_session_cookie(response, request)
    return {"cerrada": True}


def _decode_token(credentials):
    try:
        if credentials is None:
            raise jwt.InvalidTokenError()
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"],
                          options={"require": ["exp", "sub"]})
        if payload.get("sid") and not _demo_mode():
            with connection() as conn:
                active = conn.execute(
                    "SELECT 1 FROM public.auth_session WHERE session_id=%s AND account_id=%s "
                    "AND account_type=%s AND revoked_at IS NULL "
                    "AND last_activity_at > statement_timestamp() - interval '5 minutes'",
                    (payload["sid"], int(payload["sub"]), "admin" if payload.get("rol") == ADMIN_ROLE else "usuario"),
                ).fetchone()
            if active is None:
                raise jwt.InvalidTokenError()
        if not _demo_mode():
            with connection() as conn:
                present = conn.execute("SELECT to_regclass('public.revocacion_sesion') IS NOT NULL AS present").fetchone()['present']
                if present:
                    row = conn.execute('SELECT desde FROM public.revocacion_sesion WHERE cuenta_tipo=%s AND cuenta_id=%s',
                        ('admin' if payload.get('rol')==ADMIN_ROLE else 'usuario', int(payload['sub']))).fetchone()
                    if row and (not isinstance(payload.get('iat'),(int,float)) or payload['iat'] <= row['desde'].timestamp()):
                        raise jwt.InvalidTokenError()
        return payload
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError):
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"}) from None


def authenticated_user_id(credentials):
    payload = _decode_token(credentials)
    try:
        user_id = int(payload["sub"])
        if user_id <= 0 or payload.get("rol") == ADMIN_ROLE:
            raise ValueError()
    except (ValueError, TypeError, OverflowError):
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"}) from None
    return user_id


def authenticated_admin_id(credentials):
    payload = _decode_token(credentials)
    try:
        admin_id = int(payload["sub"])
        if admin_id <= 0 or payload.get("rol") != ADMIN_ROLE:
            raise ValueError()
    except (ValueError, TypeError, OverflowError):
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"}) from None
    with connection() as conn:
        row = conn.execute("SELECT id_admin, nombre, correo FROM public.admins WHERE id_admin = %s", (admin_id,)).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    return row["id_admin"]


def authenticated_profile(credentials):
    if _demo_mode():
        from .demo import authenticated_profile as demo_profile
        return demo_profile(credentials)
    payload = _decode_token(credentials)
    with connection() as conn:
        if payload.get("rol") == ADMIN_ROLE:
            row = conn.execute("SELECT id_admin, nombre, correo FROM public.admins WHERE id_admin = %s", (int(payload["sub"]),)).fetchone()
            if row is None:
                raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
            return _public_admin(row)
        user_id = int(payload["sub"])
        row = conn.execute("SELECT %s FROM public.usuario u WHERE u.id_usuario = %%s" % _PROFILE_COLUMNS,
                           (user_id,)).fetchone()
        if row is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        if str(row["tipo"]).strip().lower() in SPECIALIST_TIPOS:
            specialist = conn.execute(
                "SELECT %s FROM public.usuario u JOIN public.especialistas e ON e.id_usuario = u.id_usuario "
                "WHERE u.id_usuario = %%s" % _SPECIALIST_COLUMNS,
                (user_id,),
            ).fetchone()
            if specialist is None or not specialist["estado"]:
                raise HTTPException(403, "La cuenta de especialista está inactiva.")
            return _complete_specialist(specialist)
    return _complete(row)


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
        telefono = _telefono_opcional(datos.telefono) or None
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


def update_specialist_profile(credentials, datos):
    if _demo_mode():
        raise HTTPException(503, "La actualización de perfil de especialista requiere activar PostgreSQL en el backend.")
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        user = conn.execute("SELECT id_usuario, tipo FROM public.usuario WHERE id_usuario = %s", (user_id,)).fetchone()
        if user is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        if str(user["tipo"]).strip().lower() not in SPECIALIST_TIPOS:
            raise HTTPException(403, "Este perfil no pertenece a una cuenta de especialista.")
        previos = conn.execute("SELECT telefono, descripcion FROM public.especialistas WHERE id_usuario = %s", (user_id,)).fetchone()
        telefono = _telefono_opcional(datos.telefono) if datos.telefono is not None else (previos["telefono"] or "")
        conn.execute(
            "UPDATE public.especialistas SET telefono = %s, descripcion = %s WHERE id_usuario = %s",
            (telefono, _clear(datos.descripcion, 500) or "", user_id),
        )
        fresh = conn.execute(
            "SELECT %s FROM public.usuario u JOIN public.especialistas e ON e.id_usuario = u.id_usuario "
            "WHERE u.id_usuario = %%s" % _SPECIALIST_COLUMNS,
            (user_id,),
        ).fetchone()
    if fresh is None:
        raise HTTPException(404, "Perfil de especialista no encontrado.")
    return _complete_specialist(fresh)


def _specialist_transfer_identity(credentials, conn):
    user_id = authenticated_user_id(credentials)
    user = conn.execute(
        "SELECT u.tipo, e.id_especialista, e.estado FROM public.usuario u "
        "JOIN public.especialistas e ON e.id_usuario = u.id_usuario WHERE u.id_usuario = %s",
        (user_id,),
    ).fetchone()
    roles = ("nutrióloga", "nutriologa", "nutriologo", "nutriólogo", "nutricionista")
    if user is None or str(user["tipo"]).strip().lower() not in roles:
        raise HTTPException(403, "Solo la nutrióloga puede administrar estos datos bancarios.")
    if not user["estado"]:
        raise HTTPException(403, "La cuenta de especialista está inactiva.")
    return user["id_especialista"]


def specialist_transfer_details(credentials):
    if _demo_mode():
        raise HTTPException(503, "Los datos de transferencia requieren PostgreSQL.")
    with connection() as conn:
        specialist_id = _specialist_transfer_identity(credentials, conn)
        row = conn.execute(
            "SELECT banco, titular, clabe, actualizada_en FROM public.cuenta_transferencia_especialista "
            "WHERE id_especialista = %s",
            (specialist_id,),
        ).fetchone()
    return {
        "banco": row["banco"] if row else "",
        "titular": row["titular"] if row else "",
        "clabe": row["clabe"] if row else "",
        "actualizada_en": row["actualizada_en"] if row else None,
        "completa": bool(row and row["banco"] and row["titular"] and len(row["clabe"]) == 18),
    }


def update_specialist_transfer_details(credentials, datos):
    if _demo_mode():
        raise HTTPException(503, "Los datos de transferencia requieren PostgreSQL.")
    banco = " ".join(datos.banco.split())
    titular = " ".join(datos.titular.split())
    clabe = datos.clabe.strip()
    if clabe and (len(clabe) != 18 or not clabe.isascii() or not clabe.isdigit()):
        raise HTTPException(422, "La CLABE debe contener exactamente 18 dígitos.")
    with connection() as conn:
        specialist_id = _specialist_transfer_identity(credentials, conn)
        previous = conn.execute(
            "SELECT banco, titular, clabe FROM public.cuenta_transferencia_especialista "
            "WHERE id_especialista = %s FOR UPDATE",
            (specialist_id,),
        ).fetchone()
        changed = (
            (previous["banco"], previous["titular"], previous["clabe"]) != (banco, titular, clabe)
            if previous else bool(banco or titular or clabe)
        )
        conn.execute(
            "INSERT INTO public.cuenta_transferencia_especialista "
            "(id_especialista, banco, titular, clabe) VALUES (%s, %s, %s, %s) "
            "ON CONFLICT (id_especialista) DO UPDATE SET "
            "banco = EXCLUDED.banco, titular = EXCLUDED.titular, clabe = EXCLUDED.clabe, "
            "actualizada_en = CASE WHEN (cuenta_transferencia_especialista.banco, "
            "cuenta_transferencia_especialista.titular, cuenta_transferencia_especialista.clabe) "
            "IS DISTINCT FROM (EXCLUDED.banco, EXCLUDED.titular, EXCLUDED.clabe) "
            "THEN statement_timestamp() ELSE cuenta_transferencia_especialista.actualizada_en END",
            (specialist_id, banco, titular, clabe),
        )
        row = conn.execute(
            "SELECT banco, titular, clabe, actualizada_en FROM public.cuenta_transferencia_especialista "
            "WHERE id_especialista = %s",
            (specialist_id,),
        ).fetchone()
    complete = bool(row["banco"] and row["titular"] and len(row["clabe"]) == 18)
    return {
        **row,
        "completa": complete,
        "cambio": changed,
        "politica": "Los pagos pendientes conservan los datos de la reserva; los nuevos usan esta cuenta.",
    }


def change_password(credentials, datos):
    if _demo_mode():
        raise HTTPException(503, "El cambio de contraseña requiere activar PostgreSQL en el backend.")
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        row = conn.execute(
            "SELECT id_usuario, creada_con_google, contrasena FROM public.usuario WHERE id_usuario = %s",
            (user_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
        if row["creada_con_google"]:
            # Google-managed accounts establish a local password on first setup.
            conn.execute(
                "UPDATE public.usuario SET contrasena = %s, must_change_password = false WHERE id_usuario = %s",
                (HASHER.hash(datos.contrasena), user_id),
            )
            return {"mensaje": "Tu contraseña se estableció."}
        if not datos.contrasena_actual:
            raise HTTPException(400, "Confirma tu contraseña actual antes de cambiarla.")
        try:
            HASHER.verify(row["contrasena"], datos.contrasena_actual)
        except (VerificationError, InvalidHashError):
            raise HTTPException(401, "La contraseña actual no es correcta.") from None
        conn.execute(
            "UPDATE public.usuario SET contrasena = %s, must_change_password = false WHERE id_usuario = %s",
            (HASHER.hash(datos.contrasena), user_id),
        )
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
        raise HTTPException(413, f"La imagen no debe superar {AVATAR_MAX_BYTES // (1024 * 1024)} MB. Reduce su tamaño o guarda una versión más ligera.")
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
        row = conn.execute("SELECT correo, contrasena, tipo FROM public.usuario WHERE id_usuario=%s", (user_id,)).fetchone()
        linked = conn.execute("SELECT 1 FROM public.cuenta_social WHERE id_usuario=%s AND proveedor='google'",
                              (user_id,)).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    if str(row["tipo"]).strip().lower() in SPECIALIST_TIPOS:
        raise HTTPException(403, "Las especialistas no pueden eliminar su cuenta. El administrador gestiona su perfil.")
    nonce = None
    if datos.contrasena is not None:
        try:
            HASHER.verify(row["contrasena"], datos.contrasena)
        except (VerificationError, InvalidHashError):
            raise HTTPException(401, "La contraseña de NURA no es correcta.") from None
        nonce = None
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


def admin_profile(credentials):
    admin_id = authenticated_admin_id(credentials)
    with connection() as conn:
        row = conn.execute("SELECT id_admin, nombre, correo FROM public.admins WHERE id_admin = %s", (admin_id,)).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    return _public_admin(row)


def list_specialists():
    if _demo_mode():
        raise HTTPException(503, "La gestión de especialistas requiere activar PostgreSQL en el backend.")
    with connection() as conn:
        rows = conn.execute(
            "SELECT u.id_usuario, u.nombre, u.correo, u.tipo, e.cedula_profesional, e.telefono, e.descripcion, e.estado "
            "FROM public.usuario u JOIN public.especialistas e ON e.id_usuario = u.id_usuario "
            "WHERE lower(u.tipo) IN ('nutrióloga', 'psicóloga') ORDER BY u.id_usuario",
        ).fetchall()
    return [
        {
            "id_usuario": row["id_usuario"],
            "nombre": row["nombre"],
            "correo": row["correo"],
            "rol": _public(row)["rol"],
            "cedula_profesional": row["cedula_profesional"] or "",
            "telefono": row["telefono"] or "",
            "descripcion": row["descripcion"] or "",
            "estado": bool(row["estado"]),
        }
        for row in rows
    ]


def create_specialist(datos):
    if _demo_mode():
        raise HTTPException(503, "La creación de especialistas requiere activar PostgreSQL en el backend.")
    nombre = " ".join((datos.nombre or "").split())
    if not 2 <= len(nombre) <= 120:
        raise HTTPException(422, "Escribe el nombre legal completo (2 a 120 caracteres).")
    cedula = datos.cedula_profesional.strip()
    if not 5 <= len(cedula) <= 20:
        raise HTTPException(422, "Escribe la cédula profesional (5 a 20 caracteres).")
    telefono = _telefono(datos.telefono)  # obligatorio en el alta del admin.
    temp_password = secrets.token_urlsafe(12)
    password_hash = HASHER.hash(temp_password)
    try:
        with connection() as conn:
            duplicada = conn.execute(
                "SELECT id_usuario FROM public.especialistas WHERE cedula_profesional = %s LIMIT 1",
                (cedula,),
            ).fetchone()
            if duplicada is not None:
                raise HTTPException(409, "Esa cédula profesional ya está registrada.")
            row = conn.execute(
                "INSERT INTO public.usuario (nombre, correo, contrasena, tipo, creada_con_google, must_change_password) "
                "VALUES (%s, %s, %s, %s, false, true) RETURNING id_usuario, nombre, correo, tipo",
                (nombre, str(datos.correo).strip().lower(), password_hash, datos.rol),
            ).fetchone()
            conn.execute(
                "INSERT INTO public.especialistas (id_usuario, cedula_profesional, telefono, descripcion, estado) "
                "VALUES (%s, %s, %s, %s, %s) RETURNING id_usuario",
                (row["id_usuario"], cedula, telefono, _clear(datos.descripcion, 500) or "", True),
            )
    except UniqueViolation:
        raise HTTPException(409, "Ya existe una cuenta con ese correo electrónico.") from None
    return {
        "id_usuario": row["id_usuario"],
        "nombre": nombre,
        "correo": str(datos.correo).strip().lower(),
        "rol": datos.rol,
        "cedula_profesional": cedula,
        "telefono": telefono,
        "descripcion": datos.descripcion or "",
        "estado": True,
        "temp_password": temp_password,
    }


def update_specialist(id_usuario: int, datos):
    if _demo_mode():
        raise HTTPException(503, "La edición de especialistas requiere activar PostgreSQL en el backend.")
    if datos.nombre is not None:
        nombre = " ".join(datos.nombre.split())
        if not 2 <= len(nombre) <= 120:
            raise HTTPException(422, "Escribe el nombre legal completo (2 a 120 caracteres).")
    if datos.correo is not None and not str(datos.correo).strip():
        raise HTTPException(422, "Escribe el correo electrónico de la especialista.")
    if datos.cedula_profesional is not None and not datos.cedula_profesional.strip():
        raise HTTPException(422, "Escribe la cédula profesional.")
    if datos.cedula_profesional is not None and not 5 <= len(datos.cedula_profesional.strip()) <= 20:
        raise HTTPException(422, "Escribe la cédula profesional (5 a 20 caracteres).")
    telefono = _telefono(datos.telefono)  # obligatorio al editar desde el panel del admin.
    with connection() as conn:
        user = conn.execute("SELECT id_usuario FROM public.usuario WHERE id_usuario = %s", (id_usuario,)).fetchone()
        especial = conn.execute("SELECT id_usuario FROM public.especialistas WHERE id_usuario = %s", (id_usuario,)).fetchone()
        if user is None or especial is None:
            raise HTTPException(404, "Especialista no encontrada.")
        if datos.nombre is not None:
            conn.execute("UPDATE public.usuario SET nombre = %s WHERE id_usuario = %s", (" ".join(datos.nombre.split()), id_usuario))
        if datos.correo is not None:
            conn.execute("UPDATE public.usuario SET correo = %s WHERE id_usuario = %s",
                         (str(datos.correo).strip().lower(), id_usuario))
        if datos.rol is not None:
            conn.execute("UPDATE public.usuario SET tipo = %s WHERE id_usuario = %s", (datos.rol, id_usuario))
        if datos.cedula_profesional is not None and datos.cedula_profesional.strip():
            duplicada = conn.execute(
                "SELECT id_usuario FROM public.especialistas WHERE cedula_profesional = %s AND id_usuario <> %s LIMIT 1",
                (datos.cedula_profesional.strip(), id_usuario),
            ).fetchone()
            if duplicada is not None:
                raise HTTPException(409, "Esa cédula profesional ya está registrada.")
            conn.execute(
                "UPDATE public.especialistas SET cedula_profesional = %s WHERE id_usuario = %s",
                (datos.cedula_profesional.strip(), id_usuario),
            )
        conn.execute(
            "UPDATE public.especialistas SET telefono = %s WHERE id_usuario = %s",
            (telefono, id_usuario),
        )
        if datos.descripcion is not None:
            conn.execute("UPDATE public.especialistas SET descripcion = %s WHERE id_usuario = %s",
                         (_clear(datos.descripcion, 500) or "", id_usuario))
        if datos.estado is not None:
            conn.execute("UPDATE public.especialistas SET estado = %s WHERE id_usuario = %s", (bool(datos.estado), id_usuario))
    return True


def reset_specialist_password(id_usuario: int, contrasena: str):
    if _demo_mode():
        raise HTTPException(503, "El reset de contraseña de especialistas requiere activar PostgreSQL en el backend.")
    with connection() as conn:
        usuario = conn.execute("SELECT id_usuario FROM public.usuario WHERE id_usuario = %s", (id_usuario,)).fetchone()
        especial = conn.execute("SELECT id_usuario FROM public.especialistas WHERE id_usuario = %s", (id_usuario,)).fetchone()
        if usuario is None or especial is None:
            raise HTTPException(404, "Especialista no encontrada.")
        conn.execute(
            "UPDATE public.usuario SET contrasena = %s, must_change_password = true WHERE id_usuario = %s",
            (HASHER.hash(contrasena), id_usuario),
        )
    return {"mensaje": "Se estableció una contraseña temporal. La especialista debe cambiarla en su próximo acceso."}


def unlink_specialist_google(id_usuario: int):
    if _demo_mode():
        raise HTTPException(503, "La desvinculación de Google de especialistas requiere activar PostgreSQL en el backend.")
    with connection() as conn:
        usuario = conn.execute("SELECT id_usuario FROM public.usuario WHERE id_usuario = %s", (id_usuario,)).fetchone()
        especial = conn.execute("SELECT id_usuario FROM public.especialistas WHERE id_usuario = %s", (id_usuario,)).fetchone()
        if usuario is None or especial is None:
            raise HTTPException(404, "Especialista no encontrada.")
        conn.execute("DELETE FROM public.cuenta_social WHERE id_usuario = %s AND proveedor = 'google'", (id_usuario,))
    return {"unlinked": True}


def set_specialist_estado(id_usuario: int, estado: bool):
    if _demo_mode():
        raise HTTPException(503, "El cambio de estado de especialistas requiere activar PostgreSQL en el backend.")
    with connection() as conn:
        usuario = conn.execute("SELECT id_usuario FROM public.usuario WHERE id_usuario = %s", (id_usuario,)).fetchone()
        especial = conn.execute("SELECT id_usuario FROM public.especialistas WHERE id_usuario = %s", (id_usuario,)).fetchone()
        if usuario is None or especial is None:
            raise HTTPException(404, "Especialista no encontrada.")
        conn.execute("UPDATE public.especialistas SET estado = %s WHERE id_usuario = %s", (bool(estado), id_usuario))
    return {"estado": bool(estado)}
