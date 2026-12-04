import os
from uuid import UUID

from fastapi import HTTPException, Request, Response

COOKIE_NAME = "nura_session"
COOKIE_PATH = "/"
SESSION_MAX_AGE = 300


def session_cookie_name(request: Request) -> str:
    context = request.headers.get("x-nura-tab")
    if context is None:
        return COOKIE_NAME  # Compatibility for clients before per-tab sessions.
    try:
        parsed = UUID(context)
        if str(parsed) != context or parsed.version != 4:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(400, "El contexto de la pestaña no es válido.") from None
    return COOKIE_NAME + "_" + parsed.hex


def read_session_cookie(request: Request):
    # No fallback: an unknown tab must never inherit another account's cookie.
    return request.cookies.get(session_cookie_name(request))


def secure_cookie(request: Request) -> bool:
    forwarded = request.headers.get("x-forwarded-proto", "").split(",", 1)[0].strip().lower()
    return request.url.scheme == "https" or forwarded == "https"


def set_session_cookie(response: Response, request: Request, value: str) -> None:
    response.set_cookie(
        session_cookie_name(request),
        value,
        max_age=SESSION_MAX_AGE,
        httponly=True,
        secure=secure_cookie(request),
        samesite="lax",
        path=COOKIE_PATH,
    )
    response.headers["Cache-Control"] = "no-store"


def clear_session_cookie(response: Response, request: Request) -> None:
    response.delete_cookie(
        session_cookie_name(request),
        path=COOKIE_PATH,
        secure=secure_cookie(request),
        httponly=True,
        samesite="lax",
    )
    response.headers["Cache-Control"] = "no-store"


def require_frontend_origin(request: Request) -> None:
    allowed = {
        origin.strip().rstrip("/")
        for origin in os.getenv(
            "FRONTEND_ORIGINS",
            os.getenv("FRONTEND_ORIGIN", "http://localhost:5173"),
        ).split(",")
        if origin.strip()
    }
    if request.headers.get("origin", "").rstrip("/") not in allowed:
        raise HTTPException(403, "La solicitud de sesión no proviene de NURA.")
