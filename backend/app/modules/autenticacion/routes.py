from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from .schemas import LoginRequest, RegisterRequest, GoogleLoginRequest, GoogleLinkRequest
from .service import authenticated_profile, create_session, register_user, security

router = APIRouter(tags=["Autenticación"])

@router.post("/login")
def login(datos: LoginRequest):
    return create_session(datos.correo, datos.password)

@router.get("/perfil")
def perfil(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return authenticated_profile(credentials)

@router.post("/registro", status_code=201)
def registro(datos: RegisterRequest):
    return register_user(datos.nombre, datos.correo, datos.password)


@router.get("/auth/google/config")
def google_config(response: Response):
    from .google_service import client_id
    from .service import _demo_mode
    response.headers["Cache-Control"] = "no-store"
    enabled = bool(client_id()) and not _demo_mode()
    return {"enabled": enabled, "client_id": client_id() if enabled else None}


@router.post("/auth/google/challenge")
def google_challenge(request: Request, response: Response):
    from .google_service import challenge
    return challenge(request, response)


@router.post("/auth/google")
def google_login(datos: GoogleLoginRequest, request: Request, response: Response):
    from .google_service import google_session
    return google_session(request, response, datos.credential)


@router.get("/auth/google/link")
def google_link_status(response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .google_service import link_status
    return link_status(credentials, response)


@router.post("/auth/google/link")
def google_link(datos: GoogleLinkRequest, request: Request, response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .google_service import google_session
    return google_session(request, response, datos.credential, credentials, datos.password)
