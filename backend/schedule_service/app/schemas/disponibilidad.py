from datetime import date, time

from pydantic import BaseModel, Field, model_validator


class DisponibilidadCreate(BaseModel):
    id_especialista: int = Field(gt=0)
    fecha_inicio: date
    fecha_fin: date
    dia_semana: int = Field(ge=1, le=7)
    hora_inicio: time
    hora_fin: time
    duracion_minutos: int = Field(default=60, gt=0)

    @model_validator(mode="after")
    def validar_periodo_y_horario(self):
        if self.fecha_fin < self.fecha_inicio:
            raise ValueError(
                "La fecha final no puede ser anterior a la inicial"
            )

        if self.hora_fin <= self.hora_inicio:
            raise ValueError(
                "La hora final debe ser posterior a la inicial"
            )

        return self