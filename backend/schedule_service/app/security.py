"""Validación de identidad persistente para el servicio independiente."""
import os
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_auth_db, get_patients_db

bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class Specialist:
    user_id: int
    specialist_id: int


@dataclass(frozen=True)
class Patient:
    user_id: int
    patient_id: int


@dataclass(frozen=True)
class AgendaIdentity:
    """Identidad autenticada que puede ser paciente o especialista, según su registro."""

    role: str
    user_id: int
    patient_id: int | None = None
    specialist_id: int | None = None


def decode_user_token(credentials: HTTPAuthorizationCredentials | None) -> tuple[int, dict]:
    secret = os.getenv("JWT_SECRET")
    if not secret:
        raise HTTPException(503, "Falta configurar la autenticación del servicio.")
    try:
        if credentials is None:
            raise jwt.InvalidTokenError()
        payload = jwt.decode(credentials.credentials, secret, algorithms=["HS256"],
                             options={"require": ["exp", "sub", "rol"]})
        subject = payload["sub"]
        if not isinstance(subject, str) or not subject.isascii() or not subject.isdecimal():
            raise jwt.InvalidTokenError()
        user_id = int(subject)
        if user_id <= 0 or user_id > 2147483647 or payload["rol"] == "Admin":
            raise jwt.InvalidTokenError()
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError):
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"}) from None
    return user_id, payload


async def verificar_revocacion(db, user_id, payload):
    try:
        session_id = payload.get("sid")
        if session_id is not None:
            result = await db.execute(text("""
                SELECT 1 FROM public.auth_session
                WHERE session_id=CAST(:sid AS uuid) AND account_type='usuario'
                  AND account_id=:id AND revoked_at IS NULL
                  AND last_activity_at > statement_timestamp() - interval '5 minutes'
            """), {'sid': session_id, 'id': user_id})
            if result.mappings().one_or_none() is None:
                raise HTTPException(401, 'Sesión inválida o expirada',
                                    headers={'WWW-Authenticate':'Bearer'})
        result = await db.execute(text("SELECT to_regclass('public.revocacion_sesion') IS NOT NULL AS present"))
        row = result.mappings().one_or_none()
        if row and row.get('present') is True:
            result = await db.execute(text("SELECT desde FROM public.revocacion_sesion WHERE cuenta_tipo='usuario' AND cuenta_id=:id"), {'id':user_id})
            revoked = result.mappings().one_or_none()
            if revoked and (not isinstance(payload.get('iat'),(int,float)) or payload['iat'] <= revoked['desde'].timestamp()):
                raise HTTPException(401, 'Sesión inválida o expirada', headers={'WWW-Authenticate':'Bearer'})
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, 'No se pudo verificar la sesión.') from None


async def specialist_identity(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: AsyncSession = Depends(get_auth_db),
) -> Specialist:
    user_id, payload = decode_user_token(credentials)
    await verificar_revocacion(db, user_id, payload)

    try:
        result = await db.execute(text("""
            SELECT u.tipo, e.id_especialista, e.estado
            FROM public.usuario u
            LEFT JOIN public.especialistas e ON e.id_usuario = u.id_usuario
            WHERE u.id_usuario = :user_id
        """), {"user_id": user_id})
        row = result.mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo verificar la identidad.") from None
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    if (str(row["tipo"]).strip().lower() not in ("nutrióloga", "psicóloga")
            or row["id_especialista"] is None or not row["estado"]
            or not isinstance(payload["rol"], str)
            or payload["rol"].strip().lower() != str(row["tipo"]).strip().lower()):
        raise HTTPException(403, "La cuenta no tiene acceso a esta agenda.")
    return Specialist(user_id=user_id, specialist_id=row["id_especialista"])


async def patient_identity(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    auth_db: AsyncSession = Depends(get_auth_db),
    patients_db: AsyncSession = Depends(get_patients_db),
) -> Patient:
    """Resuelve solo vínculos existentes e inequívocos; nunca crea pacientes."""
    user_id, payload = decode_user_token(credentials)
    await verificar_revocacion(auth_db, user_id, payload)
    try:
        result = await auth_db.execute(text(
            "SELECT tipo FROM public.usuario WHERE id_usuario = :user_id"
        ), {"user_id": user_id})
        user = result.mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo verificar la identidad.") from None
    if user is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    if (str(user["tipo"]).strip().lower() != "paciente"
            or not isinstance(payload["rol"], str)
            or payload["rol"].strip().lower() != "paciente"):
        raise HTTPException(403, "La cuenta no corresponde a un paciente.")
    try:
        result = await patients_db.execute(text(
            "SELECT id_paciente FROM public.paciente WHERE id_usuario = :user_id LIMIT 2"
        ), {"user_id": user_id})
        patients = result.mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo verificar el vínculo del paciente.") from None
    if len(patients) != 1:
        raise HTTPException(409, "El vínculo del paciente no existe o requiere revisión.")
    return Patient(user_id=user_id, patient_id=patients[0]["id_paciente"])


async def agenda_identity(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    auth_db: AsyncSession = Depends(get_auth_db),
    patients_db: AsyncSession = Depends(get_patients_db),
) -> AgendaIdentity:
    """Resuelve paciente o especialista desde su registro; no confía en IDs enviados."""
    user_id, payload = decode_user_token(credentials)
    await verificar_revocacion(auth_db, user_id, payload)
    try:
        result = await auth_db.execute(text("""
            SELECT u.tipo, e.id_especialista, e.estado
            FROM public.usuario u
            LEFT JOIN public.especialistas e ON e.id_usuario = u.id_usuario
            WHERE u.id_usuario = :user_id
        """), {"user_id": user_id})
        row = result.mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo verificar la identidad.") from None
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    role = str(row["tipo"]).strip().lower()
    token_role = payload["rol"].strip().lower() if isinstance(payload["rol"], str) else None
    if role == "paciente":
        if token_role != "paciente":
            raise HTTPException(403, "La cuenta no corresponde a un paciente.")
        try:
            result = await patients_db.execute(text(
                "SELECT id_paciente FROM public.paciente WHERE id_usuario = :user_id LIMIT 2"
            ), {"user_id": user_id})
            patients = result.mappings().all()
        except (SQLAlchemyError, OSError):
            raise HTTPException(503, "No se pudo verificar el vínculo del paciente.") from None
        if len(patients) != 1:
            raise HTTPException(409, "El vínculo del paciente no existe o requiere revisión.")
        return AgendaIdentity(role="paciente", user_id=user_id, patient_id=patients[0]["id_paciente"])
    if (role in ("nutrióloga", "psicóloga") and token_role == role
            and row["id_especialista"] is not None and row["estado"]):
        return AgendaIdentity(role="especialista", user_id=user_id,
                              specialist_id=row["id_especialista"])
    raise HTTPException(403, "La cuenta no tiene acceso a la agenda.")
