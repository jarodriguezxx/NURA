from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ForumPostInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    texto: str = Field(min_length=3, max_length=1200)
    etiqueta: Literal["Reflexión", "Logro compartido", "Busca apoyo", "Acompañamiento", "Del taller"]


class ForumCommentInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    texto: str = Field(min_length=2, max_length=600)


class ForumComment(BaseModel):
    id: int
    autor: str
    texto: str
    creada_en: datetime


class ForumPost(ForumComment):
    etiqueta: str
    actualizada_en: datetime
    propia: bool
    apoyos: int
    apoyado: bool
    total_comentarios: int


class ForumPage(BaseModel):
    publicaciones: list[ForumPost]
    siguiente: int | None


class ForumCommentsPage(BaseModel):
    comentarios: list[ForumComment]
    siguiente: int | None
