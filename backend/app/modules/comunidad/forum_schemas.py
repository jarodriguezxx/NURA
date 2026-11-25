from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ForumPostInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    texto: str = Field(min_length=3, max_length=1200)
    etiqueta: str | None = Field(default=None, min_length=2, max_length=32)


class ForumTagInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    nombre: str = Field(min_length=2, max_length=32)

    @field_validator("nombre", mode="before")
    @classmethod
    def normalize_name(cls, value):
        return " ".join(value.split()) if isinstance(value, str) else value


class ForumTag(BaseModel):
    id: int
    nombre: str
    activa: bool


class ForumCommentInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    texto: str = Field(min_length=2, max_length=600)


class ForumComment(BaseModel):
    id: int
    autor: str
    texto: str
    creada_en: datetime
    estado: Literal["Visible", "Pendiente", "Rechazado"]
    propia: bool


class UnavailableContent(BaseModel):
    # No reutilizar el modelo completo: ni siquiera serializar metadatos ajenos.
    id: int
    estado: Literal["NoDisponible"] = "NoDisponible"


class ForumPost(ForumComment):
    etiqueta: str | None
    actualizada_en: datetime
    apoyos: int
    apoyado: bool
    total_comentarios: int


class ForumPage(BaseModel):
    publicaciones: list[ForumPost | UnavailableContent]
    siguiente: int | None


class ForumCommentsPage(BaseModel):
    comentarios: list[ForumComment | UnavailableContent]
    siguiente: int | None


class ForumNotification(BaseModel):
    id: int
    tipo: Literal["publicacion", "comentario"]
    contenido_id: int
    motivo: str
    creada_en: datetime
    leida: bool


class ForumNotificationsPage(BaseModel):
    notificaciones: list[ForumNotification]
    siguiente: int | None
