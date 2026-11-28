from fastapi import APIRouter, Depends, Request, Response, File, UploadFile
from fastapi.security import HTTPAuthorizationCredentials
from .schemas import (LoginRequest, RegisterRequest, GoogleLoginRequest, GoogleLinkRequest, ProfileUpdateRequest, ProfilePasswordRequest, ProfileDeleteRequest, SpecialistProfileUpdate, TransferDetailsUpdate, AdminLoginRequest, AdminCreateSpecialist, AdminUpdateSpecialist, AdminResetPassword, AdminUpdateEstado)
from .service import (authenticated_profile, create_session, register_user, security, authenticated_admin_id, admin_profile, list_specialists, create_specialist, update_specialist, reset_specialist_password, unlink_specialist_google, set_specialist_estado, update_specialist_profile)
from .session_cookie import COOKIE_NAME, require_frontend_origin

router = APIRouter(tags=["Autenticación"])

@router.post("/login")
def login(datos: LoginRequest, request: Request, response: Response):
    from .service import create_session
    return create_session(datos.correo, datos.password, request, response)


@router.post("/session/restore")
def session_restore(request: Request, response: Response):
    require_frontend_origin(request)
    from .service import restore_session
    return restore_session(request.cookies.get(COOKIE_NAME), request, response)


@router.post("/session/activity")
def session_activity(request: Request, response: Response):
    require_frontend_origin(request)
    from .service import restore_session
    return restore_session(request.cookies.get(COOKIE_NAME), request, response)


@router.post("/logout")
def logout(request: Request, response: Response):
    from .service import logout_session
    return logout_session(request.cookies.get(COOKIE_NAME), response, request)

@router.get("/perfil")
def perfil(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return authenticated_profile(credentials)

@router.post("/registro", status_code=201)
def registro(datos: RegisterRequest):
    return register_user(datos.nombre, datos.correo, datos.password)


@router.post("/perfil/actualizar")
def perfil_actualizar(datos: ProfileUpdateRequest, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import update_profile
    return update_profile(credentials, datos)


@router.post("/perfil/especialista")
def perfil_especialista(datos: SpecialistProfileUpdate, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import update_specialist_profile
    return update_specialist_profile(credentials, datos)


@router.get("/perfil/transferencia")
def perfil_transferencia(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import specialist_transfer_details
    return specialist_transfer_details(credentials)


@router.put("/perfil/transferencia")
def perfil_transferencia_actualizar(
    datos: TransferDetailsUpdate,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    from .service import update_specialist_transfer_details
    return update_specialist_transfer_details(credentials, datos)


@router.post("/perfil/contrasena")
def perfil_contrasena(datos: ProfilePasswordRequest, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import change_password
    return change_password(credentials, datos)


@router.post("/perfil/avatar")
def perfil_avatar(avatar: UploadFile = File(...), credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import set_avatar
    return set_avatar(credentials, avatar)


@router.post("/perfil/avatar/eliminar")
def perfil_avatar_eliminar(response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import remove_avatar
    return remove_avatar(credentials, response)


@router.get("/perfil/avatar")
def perfil_avatar_ver(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import avatar_response
    return avatar_response(credentials)


@router.post("/perfil/eliminar")
def perfil_eliminar(datos: ProfileDeleteRequest, request: Request, response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import delete_account
    return delete_account(credentials, request, response, datos)


@router.post("/admin/login")
def admin_login(datos: AdminLoginRequest, request: Request, response: Response):
    from .service import create_admin_session
    return create_admin_session(datos.correo, datos.password, request, response)


@router.get("/admin/perfil")
def admin_perfil(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import admin_profile
    return admin_profile(credentials)


@router.get("/admin/especialistas")
def admin_list_especialistas(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import authenticated_admin_id
    authenticated_admin_id(credentials)
    return list_specialists()


@router.post("/admin/especialistas", status_code=201)
def admin_create_especialista(datos: AdminCreateSpecialist, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import authenticated_admin_id
    authenticated_admin_id(credentials)
    return create_specialist(datos)


@router.patch("/admin/especialistas/{id}")
def admin_update_especialista(id: int, datos: AdminUpdateSpecialist, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import authenticated_admin_id
    authenticated_admin_id(credentials)
    update_specialist(id, datos)
    return {"actualizado": True}


@router.post("/admin/especialistas/{id}/contrasena")
def admin_reset_password(id: int, datos: AdminResetPassword, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import authenticated_admin_id
    authenticated_admin_id(credentials)
    reset_specialist_password(id, datos.contrasena)
    return {"mensaje": "Se estableció una contraseña temporal. La especialista debe cambiarla en su próximo acceso."}


@router.post("/admin/especialistas/{id}/google/unlink")
def admin_unlink_google(id: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import authenticated_admin_id
    authenticated_admin_id(credentials)
    unlink_specialist_google(id)
    return {"unlinked": True}


@router.patch("/admin/especialistas/{id}/estado")
def admin_set_estado(id: int, datos: AdminUpdateEstado, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    from .service import authenticated_admin_id
    authenticated_admin_id(credentials)
    set_specialist_estado(id, datos.estado)
    return {"estado": datos.estado}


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


from fastapi import BackgroundTasks
from .schemas import RecoveryRequest, RecoveryReset

@router.post('/auth/recuperar', status_code=202)
def solicitar_recuperacion(datos: RecoveryRequest, background: BackgroundTasks, response: Response):
    from .recovery import solicitar
    response.headers['Cache-Control'] = 'no-store'
    return solicitar(datos.correo, background)

@router.post('/auth/restablecer')
def restablecer_contrasena(datos: RecoveryReset, response: Response):
    from .recovery import restablecer
    response.headers['Cache-Control'] = 'no-store'
    return restablecer(datos.token, datos.password)
