from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ContentType = Literal["publicacion", "comentario"]
ContentState = Literal["Visible", "Oculto", "Retirado", "Pendiente", "Rechazado"]


class ReportInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    motivo: Literal["Acoso o discriminación", "Spam o publicidad", "Datos personales", "Contenido inapropiado", "Otro"]
    detalle: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def require_other_detail(self):
        if self.motivo == "Otro" and len(self.detalle) < 3:
            raise ValueError("Explica el motivo del reporte (al menos tres caracteres).")
        return self


class ReportReceipt(BaseModel):
    mensaje: str


class DecisionInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    # Las acciones históricas siguen aceptándose para clientes anteriores; la UI
    # utiliza únicamente aprobar/quitar. La auditoría conserva su vocabulario.
    accion: Literal["aprobar", "quitar", "mantener", "ocultar", "restaurar", "retirar", "rechazar"]
    motivo: str | None = Field(default=None, min_length=3, max_length=500)
    version: int = Field(ge=0)

    @model_validator(mode="after")
    def require_reason_by_action(self):
        if self.accion not in {"aprobar", "restaurar"} and self.motivo is None:
            raise ValueError("Indica el motivo de la decisión.")
        return self


class ModerationContent(BaseModel):
    clave: int
    tipo: ContentType
    id: int
    publicacion_id: int
    texto: str
    autor: str
    estado: ContentState
    version: int
    contexto: str | None
    estado_publicacion: ContentState
    creada_en: datetime
    total_reportes: int


class ReportItem(BaseModel):
    id: int
    motivo: str
    detalle: str
    texto_reportado: str
    version_reportada: int
    creada_en: datetime
    contenido: ModerationContent


class ReportsPage(BaseModel):
    reportes: list[ReportItem]
    siguiente: int | None


class ModerationPage(BaseModel):
    contenidos: list[ModerationContent]
    siguiente: int | None
