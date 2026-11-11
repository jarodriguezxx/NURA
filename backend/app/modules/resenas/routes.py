from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app.modules.autenticacion.database import connection
from app.modules.autenticacion.service import authenticated_admin_id, security

router = APIRouter(tags=["Reseñas"])
Topic = Literal["Experiencia general", "Consulta nutricional", "Cursos y talleres", "Mi diario"]


class ReviewInput(BaseModel):
    tema: Topic
    estrellas: int = Field(ge=1, le=5, strict=True)
    comentario: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=500)]


class ReviewDecision(BaseModel):
    estado: Literal["aprobada", "rechazada"]


def require_admin(credentials=Depends(security)):
    return authenticated_admin_id(credentials)


@router.get("/resenas")
def public_reviews():
    with connection() as conn:
        return conn.execute(
            """SELECT id, tema, estrellas, comentario FROM public.resena_inicio
               WHERE estado = 'aprobada' ORDER BY revisada_en DESC, id DESC LIMIT 30"""
        ).fetchall()


@router.post("/resenas", status_code=201)
def submit_review(data: ReviewInput):
    with connection() as conn:
        conn.execute(
            "INSERT INTO public.resena_inicio (tema, estrellas, comentario) VALUES (%s, %s, %s)",
            (data.tema, data.estrellas, data.comentario),
        )
    return {"estado": "pendiente"}


@router.get("/admin/resenas", dependencies=[Depends(require_admin)])
def pending_reviews():
    with connection() as conn:
        return conn.execute(
            """SELECT id, tema, estrellas, comentario, creada_en FROM public.resena_inicio
               WHERE estado = 'pendiente' ORDER BY creada_en, id LIMIT 50"""
        ).fetchall()


@router.patch("/admin/resenas/{review_id}")
def moderate_review(review_id: int, data: ReviewDecision, admin_id=Depends(require_admin)):
    with connection() as conn:
        result = conn.execute(
            """UPDATE public.resena_inicio SET estado = %s, revisada_en = now(), revisada_por = %s
               WHERE id = %s AND estado = 'pendiente' RETURNING id""",
            (data.estado, admin_id, review_id),
        ).fetchone()
    if result is None:
        raise HTTPException(409, "La reseña ya fue revisada o dejó de estar disponible.")
    return {"estado": data.estado}
