"""Reglas temporales acordadas para la futura etapa 2B de citas.

Utilidades aisladas: todavía no modifican reservas ni exponen endpoints.
"""
from datetime import datetime, timedelta, timezone


PLAZO_CANCELACION = timedelta(hours=2)
PLAZOS_REAGENDA = {"paciente": timedelta(hours=6), "especialista": timedelta(hours=3)}
VIGENCIA_SOLICITUD = timedelta(hours=2)
VIGENCIA_PAGO = timedelta(hours=48)


def _utc(instante: datetime) -> datetime:
    if instante.utcoffset() is None:
        raise ValueError("El instante debe incluir zona horaria.")
    return instante.astimezone(timezone.utc)


def puede_solicitar_cita(inicio: datetime, ahora: datetime) -> bool:
    """Una nueva solicitud necesita al menos dos horas antes del inicio."""
    return _utc(ahora) <= _utc(inicio) - VIGENCIA_SOLICITUD


def puede_cancelar(inicio: datetime, ahora: datetime) -> bool:
    """El límite de dos horas es inclusivo para ambas partes."""
    return _utc(ahora) <= _utc(inicio) - PLAZO_CANCELACION


def puede_solicitar_reagenda(inicio: datetime, ahora: datetime, rol: str) -> bool:
    """Comprueba el plazo de la parte solicitante, comparando instantes reales."""
    if rol not in PLAZOS_REAGENDA:
        raise ValueError("Rol no válido para solicitar reagenda.")
    return _utc(ahora) <= _utc(inicio) - PLAZOS_REAGENDA[rol]


def vencimiento_solicitud(creada: datetime) -> datetime:
    """La solicitud o contrapropuesta vence dos horas después de su creación."""
    return _utc(creada) + VIGENCIA_SOLICITUD
