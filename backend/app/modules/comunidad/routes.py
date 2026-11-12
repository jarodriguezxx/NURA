from fastapi import APIRouter, Depends, Query, Response
from fastapi.security import HTTPAuthorizationCredentials

from ..autenticacion.service import authenticated_profile, security
from .auth import pin_manager
from . import storage
from .schemas import FacebookFeedPage, FacebookPin
from .security import check_rate
from .service import change_pin, list_facebook_posts, page_id

router = APIRouter(prefix="/api/facebook", tags=["Comunidad"])


@router.get("/posts", response_model=FacebookFeedPage)
def facebook_posts(response: Response, cursor: str | None = Query(default=None, min_length=1, max_length=12000),
                   credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    profile = authenticated_profile(credentials)
    check_rate("read:" + profile["rol"] + ":" + profile["correo"])
    response.headers["Cache-Control"] = "no-store"
    return list_facebook_posts(cursor)


@router.get("/pins", response_model=list[FacebookPin])
def facebook_pins(response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    actor = pin_manager(credentials)
    check_rate(f"pins-read:{actor['rol']}:{actor['id']}")
    response.headers["Cache-Control"] = "no-store"
    return storage.list_pins(page_id())


@router.post("/pins/{post_id}", response_model=list[FacebookPin])
def pin_facebook_post(post_id: str, response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    actor = pin_manager(credentials)
    check_rate(f"write:{actor['rol']}:{actor['id']}", limit=10)
    response.headers["Cache-Control"] = "no-store"
    return change_pin(post_id, actor["id"], True, actor["rol"])


@router.delete("/pins/{post_id}", response_model=list[FacebookPin])
def unpin_facebook_post(post_id: str, response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    actor = pin_manager(credentials)
    check_rate(f"write:{actor['rol']}:{actor['id']}", limit=10)
    response.headers["Cache-Control"] = "no-store"
    return change_pin(post_id, actor["id"], False, actor["rol"])
