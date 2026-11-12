import os

from fastapi import HTTPException

from ..autenticacion.service import authenticated_admin_id, authenticated_profile, authenticated_user_id, _decode_token


def pin_manager(credentials):
    # Reutilizar la validación de existencia del Admin y de actividad de especialista.
    if _decode_token(credentials).get("rol") == "Admin":
        return {"id": authenticated_admin_id(credentials), "rol": "Admin"}
    if os.getenv("AUTH_MODE", "postgres") == "demo":
        raise HTTPException(401, "La fijación requiere una cuenta persistente autorizada.")
    profile = authenticated_profile(credentials)
    if profile["rol"] != "Nutrióloga":
        raise HTTPException(401, "Esta cuenta no puede gestionar publicaciones fijadas.")
    return {"id": authenticated_user_id(credentials), "rol": "Nutrióloga"}


def forum_user(credentials):
    profile = authenticated_profile(credentials)
    if os.getenv("AUTH_MODE", "postgres") == "demo":
        raise HTTPException(503, "El Foro requiere PostgreSQL y una cuenta persistente.")
    if profile["rol"] not in ("Paciente", "Nutrióloga", "Psicóloga"):
        raise HTTPException(403, "El Foro está disponible para pacientes y especialistas activas.")
    return authenticated_user_id(credentials)


def forum_moderator(credentials):
    user_id = forum_user(credentials)
    # Perfil consulta rol almacenado y actividad actual, no confía solo en el JWT.
    if authenticated_profile(credentials)["rol"] != "Nutrióloga":
        raise HTTPException(403, "Solo la nutrióloga activa puede moderar el Foro.")
    return user_id
