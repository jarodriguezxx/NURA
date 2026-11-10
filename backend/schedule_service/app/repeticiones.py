"""Generación y validación temporal de candidatos, sin persistencia ni rutas."""
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Iterable, Iterator

from app.zonas import (FranjaCambioHorario, HoraLocalAmbigua, HoraLocalInexistente,
                       franja_local_a_utc, validar_zona_iana)


@dataclass(frozen=True)
class ResultadoFranja:
    fecha: date
    inicio_utc: datetime | None = None
    fin_utc: datetime | None = None
    error: str | None = None


def generar_candidatos(
    fecha_inicio: date,
    fecha_fin: date,
    dias_semana: Iterable[int],
    hora_inicio: time,
    hora_fin: time,
    zona_iana: str,
) -> Iterator[ResultadoFranja]:
    """Genera fechas ISO seleccionadas de forma perezosa, incluyendo ambos extremos.

    La persona que integre esta función deberá limitar el período antes de usarla
    con datos externos. Los resultados no consultan ni guardan datos en PostgreSQL.
    """
    if (not isinstance(fecha_inicio, date) or isinstance(fecha_inicio, datetime)
            or not isinstance(fecha_fin, date) or isinstance(fecha_fin, datetime)
            or fecha_fin < fecha_inicio):
        raise ValueError("El período debe contener fechas válidas y ordenadas.")
    try:
        dias = tuple(dias_semana)
    except TypeError:
        raise ValueError("Se requiere al menos un día de la semana.") from None
    if not dias or any(type(dia) is not int or not 1 <= dia <= 7 for dia in dias):
        raise ValueError("Los días deben estar entre 1 (lunes) y 7 (domingo).")
    if (not isinstance(hora_inicio, time) or not isinstance(hora_fin, time)
            or hora_inicio.tzinfo is not None or hora_fin.tzinfo is not None
            or hora_fin <= hora_inicio):
        raise ValueError("Se requieren horas locales ordenadas dentro del mismo día.")
    validar_zona_iana(zona_iana)
    seleccion = frozenset(dias)

    def iterar() -> Iterator[ResultadoFranja]:
        fecha = fecha_inicio
        while True:
            if fecha.isoweekday() in seleccion:
                try:
                    inicio, fin = franja_local_a_utc(datetime.combine(fecha, hora_inicio),
                                                     datetime.combine(fecha, hora_fin), zona_iana)
                    yield ResultadoFranja(fecha=fecha, inicio_utc=inicio, fin_utc=fin)
                except HoraLocalInexistente:
                    yield ResultadoFranja(fecha=fecha, error="hora_inexistente")
                except HoraLocalAmbigua:
                    yield ResultadoFranja(fecha=fecha, error="hora_ambigua")
                except FranjaCambioHorario:
                    yield ResultadoFranja(fecha=fecha, error="cambio_horario")
                except OverflowError:
                    yield ResultadoFranja(fecha=fecha, error="fecha_fuera_rango")
            if fecha == fecha_fin:
                break
            fecha += timedelta(days=1)

    return iterar()
