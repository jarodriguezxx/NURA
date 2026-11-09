from datetime import date, time

from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator


class ExcepcionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fecha: date
    disponible: StrictBool
    hora_inicio: time | None = None
    hora_fin: time | None = None
    motivo: str | None = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def validar_horario(self):
        if not self.disponible:
            if self.hora_inicio is not None or self.hora_fin is not None:
                raise ValueError("Un día bloqueado no admite horas.")
        else:
            if self.hora_inicio is None or self.hora_fin is None:
                raise ValueError("Un horario especial requiere ambas horas.")
            if self.hora_inicio.utcoffset() is not None or self.hora_fin.utcoffset() is not None:
                raise ValueError("Las horas de la excepción deben ser locales y sin zona horaria.")
            if self.hora_fin <= self.hora_inicio:
                raise ValueError("La hora final debe ser posterior a la inicial.")
        return self
