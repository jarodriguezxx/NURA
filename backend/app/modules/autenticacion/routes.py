from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials
from .schemas import LoginRequest
from .service import authenticated_profile, create_session, security

router = APIRouter(tags=["Autenticación"])

@router.post("/login")
def login(datos: LoginRequest):
    return create_session(datos.correo, datos.password)

@router.get("/perfil")
def perfil(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return authenticated_profile(credentials)
