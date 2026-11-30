"""Request validation for the workshops module; answers follow the same Spanish style."""
from datetime import date, time
from typing import Annotated, Literal

from pydantic import BaseModel, Field

Modalidad = Literal["En línea", "Presencial", "En línea y presencial"]
ModalidadSesion = Literal["En línea", "Presencial"]
TipoPrograma = Literal["Curso", "Taller", "Evento", "Conferencia"]
EstadoTaller = Literal["Borrador", "Publicado", "Cerrado"]
# Nine typed fichas per course; only these two accept evidence uploads.
TipoActividad = Literal["Bienvenida", "Título", "Contenido", "Recurso", "Nota", "Actividad",
                        "Autoevaluación", "Chat", "Despedida"]
TIPOS_EVIDENCIA = ("Actividad", "Autoevaluación")
# Borrador stays hidden from patients; only Activa can be read and submitted.
EstadoActividad = Literal["Borrador", "Activa", "Deshabilitada"]
# Course keywords (chips): short words that support the description, up to ten.
PalabraClave = Annotated[str, Field(min_length=1, max_length=30)]


class FechaPrograma(BaseModel):
    fecha: date
    modalidad: ModalidadSesion
    hora: time | None = None
    sede: str | None = Field(default=None, max_length=250)
    enlace: str | None = Field(default=None, max_length=2000)


class DatosPrograma(BaseModel):
    fecha_pago_inicio: date | None = None
    fecha_pago_fin: date | None = None
    tipo_programa: TipoPrograma = "Curso"
    precio_centavos: int | None = Field(default=None, strict=True, ge=0, le=99_999_999)
    confirmacion_automatica: bool = False
    sede: str | None = Field(default=None, max_length=250)
    enlace: str | None = Field(default=None, max_length=2000)
    numero_sesiones: int | None = Field(default=None, ge=1, le=100)
    hora_inicio: time | None = None
    ponente: str | None = Field(default=None, max_length=120)
    calendario: list[FechaPrograma] = Field(default_factory=list, max_length=100)


class TallerCreate(DatosPrograma):
    nombre: str = Field(min_length=3, max_length=120)
    descripcion: str | None = Field(default=None, max_length=2000)
    palabras_clave: list[PalabraClave] = Field(default_factory=list, max_length=10)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    modalidad: Modalidad = "En línea"
    cupo_maximo: int = Field(ge=1, le=100)
    estado: EstadoTaller = "Borrador"


class TallerUpdate(DatosPrograma):
    nombre: str | None = Field(default=None, min_length=3, max_length=120)
    descripcion: str | None = Field(default=None, max_length=2000)
    palabras_clave: list[PalabraClave] | None = Field(default=None, max_length=10)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    modalidad: Modalidad | None = None
    cupo_maximo: int | None = Field(default=None, ge=1, le=100)
    estado: EstadoTaller | None = None


class OrdenActividades(BaseModel):
    """The specialist drops the fichas into their final order: the complete list of ids."""
    ids: list[int] = Field(min_length=1, max_length=500)


class ActividadCreate(BaseModel):
    titulo: str = Field(min_length=3, max_length=160)
    instrucciones: str | None = Field(default=None, max_length=5000)
    tipo: TipoActividad = "Actividad"
    permite_archivo: bool = True
    # None means "the default for this type": on for Bienvenida/Título, off for the rest.
    vista_previa: bool | None = None
    estado: EstadoActividad = "Borrador"


class ActividadUpdate(BaseModel):
    titulo: str | None = Field(default=None, min_length=3, max_length=160)
    instrucciones: str | None = Field(default=None, max_length=5000)
    tipo: TipoActividad | None = None
    permite_archivo: bool | None = None
    vista_previa: bool | None = None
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


class SolicitudDecision(BaseModel):
    """The specialist resolves a join request: accept (subject to capacity) or reject."""
    accion: Literal["aceptar", "rechazar"]


class ComentarioCreate(BaseModel):
    """One message in a Chat ficha; the text is trimmed in the service before saving."""
    texto: str = Field(min_length=1, max_length=2000)


class ComentarioUpdate(BaseModel):
    """The author corrects her own message; nobody can rewrite someone else's."""
    texto: str = Field(min_length=1, max_length=2000)
