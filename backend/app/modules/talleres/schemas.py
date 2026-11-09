"""Request validation for the workshops module; answers follow the same Spanish style."""
from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

Modalidad = Literal["En línea", "Presencial", "En línea y presencial"]
EstadoTaller = Literal["Borrador", "Publicado", "Cerrado"]
TipoActividad = Literal["Actividad", "Autoevaluación"]
# Borrador stays hidden from patients; only Activa can be read and submitted.
EstadoActividad = Literal["Borrador", "Activa", "Deshabilitada"]


class TallerCreate(BaseModel):
    nombre: str = Field(min_length=3, max_length=120)
    descripcion: str | None = Field(default=None, max_length=2000)
    tema: str | None = Field(default=None, max_length=120)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    modalidad: Modalidad = "En línea"
    cupo_maximo: int = Field(ge=1, le=100)
    estado: EstadoTaller = "Borrador"


class TallerUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=3, max_length=120)
    descripcion: str | None = Field(default=None, max_length=2000)
    tema: str | None = Field(default=None, max_length=120)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    modalidad: Modalidad | None = None
    cupo_maximo: int | None = Field(default=None, ge=1, le=100)
    estado: EstadoTaller | None = None


class ActividadCreate(BaseModel):
    titulo: str = Field(min_length=3, max_length=160)
    instrucciones: str | None = Field(default=None, max_length=5000)
    tipo: TipoActividad = "Actividad"
    permite_archivo: bool = True
    estado: EstadoActividad = "Borrador"


class ActividadUpdate(BaseModel):
    titulo: str | None = Field(default=None, min_length=3, max_length=160)
    instrucciones: str | None = Field(default=None, max_length=5000)
    tipo: TipoActividad | None = None
    permite_archivo: bool | None = None
    estado: EstadoActividad | None = None


class RecursoCreate(BaseModel):
    """An external video/link resource; the URL scheme is checked in the service."""
    nombre: str = Field(min_length=2, max_length=255)
    url: str = Field(min_length=8, max_length=2000)


class RecursoUpdate(BaseModel):
    """Specialist edits: rename any resource; only links may change their URL."""
    nombre: str | None = Field(default=None, min_length=2, max_length=255)
    url: str | None = Field(default=None, min_length=8, max_length=2000)


class EvidenciaUpdate(BaseModel):
    """The owner fixes her own comment after a mistaken upload (null clears it)."""
    comentario: str | None = Field(default=None, max_length=2000)


class InscripcionCreate(BaseModel):
    correo: str | None = Field(default=None, min_length=5, max_length=254)
    id_paciente: int | None = None
