"""Validación de horas locales sin suponer una zona del servidor."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


class ZonaHorariaInvalida(ValueError):
    pass


class HoraLocalInexistente(ValueError):
    pass


class HoraLocalAmbigua(ValueError):
    pass


class FranjaCambioHorario(ValueError):
    pass


def validar_zona_iana(zona_iana: str) -> ZoneInfo:
    """Obtiene una zona explícita o devuelve un error controlado."""
    if not isinstance(zona_iana, str) or not zona_iana:
        raise ZonaHorariaInvalida("Se requiere una zona horaria IANA válida.")
    try:
        return ZoneInfo(zona_iana)
    except (ZoneInfoNotFoundError, ValueError):
        raise ZonaHorariaInvalida("Se requiere una zona horaria IANA válida.") from None


def hora_local_a_utc(hora_local: datetime, zona_iana: str) -> datetime:
    """Convierte una hora local inequívoca a UTC o rechaza la entrada."""
    if not isinstance(hora_local, datetime) or hora_local.tzinfo is not None:
        raise ValueError("La fecha y hora local deben ser explícitas y no incluir una zona.")
    zona = validar_zona_iana(zona_iana)

    instantes = set()
    for fold in (0, 1):
        candidato = hora_local.replace(tzinfo=zona, fold=fold).astimezone(timezone.utc)
        if candidato.astimezone(zona).replace(tzinfo=None) == hora_local:
            instantes.add(candidato)
    if not instantes:
        raise HoraLocalInexistente("La hora local no existe en esa zona.")
    if len(instantes) > 1:
        raise HoraLocalAmbigua("La hora local es ambigua en esa zona.")
    return instantes.pop()


def franja_local_a_utc(inicio_local: datetime, fin_local: datetime, zona_iana: str) -> tuple[datetime, datetime]:
    """Valida una franja del mismo día y rechaza cambios de desplazamiento en ella."""
    inicio_utc = hora_local_a_utc(inicio_local, zona_iana)
    fin_utc = hora_local_a_utc(fin_local, zona_iana)
    if inicio_local.date() != fin_local.date() or fin_local <= inicio_local:
        raise ValueError("La franja debe empezar y terminar en el mismo día, con horas ordenadas.")
    zona = ZoneInfo(zona_iana)
    offset_inicial = inicio_utc.astimezone(zona).utcoffset()
    actual = inicio_utc
    while fin_utc - actual > timedelta(minutes=1):
        actual += timedelta(minutes=1)
        if actual.astimezone(zona).utcoffset() != offset_inicial:
            raise FranjaCambioHorario("La franja atraviesa un cambio de horario.")
    if fin_utc.astimezone(zona).utcoffset() != offset_inicial:
        raise FranjaCambioHorario("La franja atraviesa un cambio de horario.")
    return inicio_utc, fin_utc
