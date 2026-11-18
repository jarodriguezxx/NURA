from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from fastapi.security import HTTPAuthorizationCredentials

from ..autenticacion.service import security
from .auth import forum_moderator
from .forum_routes import PostId, writer
from .moderation_schemas import ContentType, DecisionInput, ModerationContent, ModerationPage, ReportInput, ReportReceipt, ReportsPage
from . import moderation_storage as store
from .security import check_rate

router = APIRouter(prefix="/api/foro", tags=["Moderación del Foro"])


def moderator(response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    user_id = forum_moderator(credentials)
    response.headers["Cache-Control"] = "no-store"
    check_rate(f"foro-moderator:{user_id}", limit=120)
    return user_id


@router.post("/reportes/{kind}/{content_id}", response_model=ReportReceipt)
def report(kind: ContentType, content_id: PostId, data: ReportInput, user_id: int = Depends(writer)):
    check_rate(f"foro-report:{user_id}", limit=10)
    return store.report(user_id, kind, content_id, data)


@router.get("/moderacion/resumen")
def summary(user_id: int = Depends(moderator)):
    return store.pending_count()


@router.get("/moderacion/reportes", response_model=ReportsPage)
def reports(antes: int | None = Query(default=None, gt=0, le=9007199254740991),
            limite: int = Query(default=20, ge=1, le=50), user_id: int = Depends(moderator)):
    return store.reports_page(antes, limite)


@router.get("/moderacion/contenidos", response_model=ModerationPage)
def hidden(estado: Literal["Oculto", "Retirado", "Pendiente", "Rechazado"], antes: int | None = Query(default=None, gt=0, le=9007199254740991),
           limite: int = Query(default=20, ge=1, le=50), user_id: int = Depends(moderator)):
    return store.hidden_page(estado, antes, limite)


@router.get("/moderacion/{kind}/{content_id}", response_model=ModerationContent)
def content(kind: ContentType, content_id: PostId, user_id: int = Depends(moderator)):
    return store.get_content(kind, content_id)


@router.post("/moderacion/{kind}/{content_id}", response_model=ModerationContent)
def decision(kind: ContentType, content_id: PostId, data: DecisionInput, user_id: int = Depends(moderator)):
    check_rate(f"foro-decision:{user_id}", limit=30)
    return store.decide(user_id, kind, content_id, data)
