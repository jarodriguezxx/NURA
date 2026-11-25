from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Response
from fastapi.security import HTTPAuthorizationCredentials

from ..autenticacion.service import security
from .auth import forum_user
from . import forum_storage as store
from .forum_schemas import ForumComment, ForumCommentInput, ForumCommentsPage, ForumPage, ForumPost, ForumPostInput
from .forum_schemas import ForumNotificationsPage, ForumTag
from . import notification_storage, tag_storage
from .security import check_rate

router = APIRouter(prefix="/api/foro", tags=["Foro"])
PostId = Annotated[int, Path(gt=0, le=9007199254740991)]


def user(response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    user_id = forum_user(credentials)
    response.headers["Cache-Control"] = "no-store"
    check_rate(f"foro-read:{user_id}", limit=120)
    return user_id


def writer(user_id: int = Depends(user)):
    check_rate(f"foro-write:{user_id}", limit=30)
    return user_id


@router.get("/notificaciones/resumen")
def notification_summary(user_id: int = Depends(user)):
    return notification_storage.unread_count(user_id)


@router.get("/notificaciones", response_model=ForumNotificationsPage)
def notifications(antes: int | None = Query(default=None, gt=0, le=9007199254740991),
                  limite: int = Query(default=20, ge=1, le=50), user_id: int = Depends(user)):
    return notification_storage.list_notifications(user_id, antes, limite)


@router.post("/notificaciones/{notification_id}/leida")
def read_notification(notification_id: PostId, user_id: int = Depends(writer)):
    return notification_storage.mark_read(user_id, notification_id)


@router.get("/publicaciones", response_model=ForumPage)
def publications(antes: int | None = Query(default=None, gt=0, le=9007199254740991),
                 etiqueta: str | None = Query(default=None, min_length=2, max_length=32),
                 limite: int = Query(default=20, ge=1, le=50), user_id: int = Depends(user)):
    return store.list_posts(user_id, antes, limite, etiqueta)


@router.get("/etiquetas", response_model=list[ForumTag])
def tags(user_id: int = Depends(user)):
    return tag_storage.list_tags()


@router.post("/publicaciones", response_model=ForumPost, status_code=201)
def publish(data: ForumPostInput, user_id: int = Depends(writer)):
    return store.create_post(user_id, data)


@router.patch("/publicaciones/{post_id}", response_model=ForumPost)
def edit(post_id: PostId, data: ForumPostInput, user_id: int = Depends(writer)):
    return store.edit_post(user_id, post_id, data)


@router.get("/publicaciones/{post_id}/comentarios", response_model=ForumCommentsPage)
def comments(post_id: PostId, despues: int | None = Query(default=None, gt=0, le=9007199254740991),
             limite: int = Query(default=30, ge=1, le=50), user_id: int = Depends(user)):
    return store.list_comments(user_id, post_id, despues, limite)


@router.post("/publicaciones/{post_id}/comentarios", response_model=ForumComment, status_code=201)
def comment(post_id: PostId, data: ForumCommentInput, user_id: int = Depends(writer)):
    return store.create_comment(user_id, post_id, data)


@router.post("/publicaciones/{post_id}/apoyo", response_model=ForumPost)
def support(post_id: PostId, user_id: int = Depends(writer)):
    return store.set_support(user_id, post_id, True)


@router.delete("/publicaciones/{post_id}/apoyo", response_model=ForumPost)
def unsupport(post_id: PostId, user_id: int = Depends(writer)):
    return store.set_support(user_id, post_id, False)
