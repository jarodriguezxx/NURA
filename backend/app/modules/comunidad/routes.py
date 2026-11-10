from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials

from ..autenticacion.service import authenticated_profile, security
from .schemas import FacebookPost
from .service import list_facebook_posts

router = APIRouter(prefix="/api/facebook", tags=["Comunidad"])


@router.get("/posts", response_model=list[FacebookPost])
def facebook_posts(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    authenticated_profile(credentials)
    return list_facebook_posts()
