from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials
from .schemas import LoginRequest, RegisterRequest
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
