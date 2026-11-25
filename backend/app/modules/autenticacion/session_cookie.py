import os

from fastapi import HTTPException, Request, Response

COOKIE_NAME = "nura_session"
COOKIE_PATH = "/"
SESSION_MAX_AGE = 300


def secure_cookie(request: Request) -> bool:
    forwarded = request.headers.get("x-forwarded-proto", "").split(",", 1)[0].strip().lower()
    return request.url.scheme == "https" or forwarded == "https"


def set_session_cookie(response: Response, request: Request, value: str) -> None:
    response.set_cookie(
        COOKIE_NAME,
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
        COOKIE_NAME,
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
