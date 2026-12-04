"""Contratos de reserva y consulta de citas propias."""
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.zonas import validar_zona_iana


class CitaCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id_especialista: int = Field(gt=0, le=2147483647)
    # Instante exacto de un bloque publicado por GET /api/agenda/horarios.
    inicio_utc: datetime
    modalidad: Literal["presencial", "virtual", "por_definir"] = "por_definir"
    zona_horaria: str = Field(max_length=100)

    @field_validator("inicio_utc")
    @classmethod
    def exigir_instante(cls, value):
        if value.utcoffset() is None:
            raise ValueError("El inicio debe incluir un desplazamiento horario explícito.")
        return value.astimezone(timezone.utc)

    @field_validator("zona_horaria")
    @classmethod
    def validar_zona(cls, value):
        validar_zona_iana(value)
        return value


class CitaAceptacion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    modalidad: Literal["presencial", "virtual"]
