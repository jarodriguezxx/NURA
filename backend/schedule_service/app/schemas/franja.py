"""Contrato de registro acotado para disponibilidad por fecha."""
from datetime import date, time
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.zonas import validar_zona_iana

MAX_DIAS = 366
MAX_CANDIDATOS = 1000
Modalidad = Literal["presencial", "virtual"]
_ORDEN_MODALIDADES = {"presencial": 0, "virtual": 1}


def _normalizar_modalidades(modalidades, ubicacion, direccion):
    """Valida la combinación; nunca asigna modalidades a quien no las indicó."""
    if modalidades is None:
        if ubicacion is not None or direccion is not None:
            raise ValueError("Sin modalidades no se admite ubicación ni dirección.")
        return None, None, None
    if len(set(modalidades)) != len(modalidades):
        raise ValueError("Las modalidades no deben repetirse.")
    modalidades = sorted(modalidades, key=_ORDEN_MODALIDADES.__getitem__)
    if "presencial" in modalidades:
        if not ubicacion or not direccion:
            raise ValueError("La modalidad presencial exige ubicación y dirección del consultorio.")
    elif ubicacion is not None or direccion is not None:
        raise ValueError("Solo una franja presencial admite ubicación y dirección.")
    return modalidades, ubicacion, direccion


class _DatosModalidad(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ubicacion: str | None = Field(default=None, max_length=255)
    direccion: str | None = Field(default=None, max_length=500)

    @field_validator("ubicacion", "direccion")
    @classmethod
    def limpiar_texto(cls, value):
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("La ubicación y la dirección no pueden quedar vacías.")
        return value


class FranjaEntrada(_DatosModalidad):
    hora_inicio: time
    hora_fin: time
    duracion_minutos: int = Field(default=60, strict=True, gt=0, le=1440)
    modalidades: list[Modalidad] | None = Field(default=None, min_length=1, max_length=2)

    @model_validator(mode="after")
    def validar_horas_y_modalidades(self):
        if (self.hora_inicio.tzinfo is not None or self.hora_fin.tzinfo is not None
                or self.hora_fin <= self.hora_inicio):
            raise ValueError("Las horas deben ser locales, ordenadas y del mismo día.")
        segundos = (self.hora_fin.hour - self.hora_inicio.hour) * 3600
        segundos += (self.hora_fin.minute - self.hora_inicio.minute) * 60
        segundos += self.hora_fin.second - self.hora_inicio.second
        segundos += (self.hora_fin.microsecond - self.hora_inicio.microsecond) / 1000000
        if self.duracion_minutos * 60 > segundos:
            raise ValueError("La duración debe caber dentro de la franja.")
        self.modalidades, self.ubicacion, self.direccion = _normalizar_modalidades(
            self.modalidades, self.ubicacion, self.direccion)
        return self


class ConfigurarFranja(_DatosModalidad):
    """Fija modalidades de una franja existente; no se usa para crearlas."""

    modalidades: list[Modalidad] = Field(min_length=1, max_length=2)

    @model_validator(mode="after")
    def validar_modalidades(self):
        self.modalidades, self.ubicacion, self.direccion = _normalizar_modalidades(
            self.modalidades, self.ubicacion, self.direccion)
        return self


class FranjasBase(BaseModel):
    model_config = ConfigDict(extra="forbid")

    zona_horaria: str = Field(max_length=100)
    franjas: list[FranjaEntrada] = Field(min_length=1, max_length=32)

    @field_validator("zona_horaria")
    @classmethod
    def validar_zona(cls, value):
        validar_zona_iana(value)
        return value


class FranjasFecha(FranjasBase):
    tipo: Literal["fecha"]
    fecha: date


class FranjasRepeticion(FranjasBase):
    tipo: Literal["repeticion"]
    fecha_inicio: date
    fecha_fin: date
    dias_semana: list[Annotated[int, Field(strict=True, ge=1, le=7)]] = Field(min_length=1, max_length=7)

    @model_validator(mode="after")
    def validar_periodo(self):
        dias = (self.fecha_fin - self.fecha_inicio).days + 1
        if not 1 <= dias <= MAX_DIAS:
            raise ValueError(f"El período debe contener entre 1 y {MAX_DIAS} días, inclusive.")
        # Cota técnica de trabajo, no horizonte de anticipación de citas.
        fechas = sum(1 for offset in range(dias)
                     if (self.fecha_inicio.isoweekday() - 1 + offset) % 7 + 1 in self.dias_semana)
        if fechas == 0:
            raise ValueError("El período no contiene ninguno de los días seleccionados.")
        if fechas * len(self.franjas) > MAX_CANDIDATOS:
            raise ValueError(f"La solicitud no puede generar más de {MAX_CANDIDATOS} franjas.")
        return self


RegistroFranjas = Annotated[FranjasFecha | FranjasRepeticion, Field(discriminator="tipo")]
