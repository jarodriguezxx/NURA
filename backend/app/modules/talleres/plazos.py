"""Cierre de pagos del curso: instantes locales convertidos a UTC."""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
from fastapi import HTTPException

ZONA_CURSO = ZoneInfo('America/Mazatlan')
HORAS_ANTES_CURSO = 2
CIERRE_CURSO_SQL = """(SELECT ((p.fecha_inicio + p.hora_inicio) AT TIME ZONE 'America/Mazatlan')
    - interval '2 hours' FROM public.taller p WHERE p.id_taller = i.id_taller
    AND p.tipo_programa = 'Curso' AND p.fecha_inicio IS NOT NULL AND p.hora_inicio IS NOT NULL)"""
PLAZO_RESERVA_SQL = f"CASE WHEN i.reserva_pago_hasta IS NULL THEN NULL ELSE LEAST(i.reserva_pago_hasta, {CIERRE_CURSO_SQL}) END"

def cierre_curso(taller):
    if taller.get('tipo_programa') != 'Curso' or not taller.get('fecha_inicio') or not taller.get('hora_inicio'):
        return None
    fecha, hora = taller['fecha_inicio'], taller['hora_inicio']
    if isinstance(fecha, str): fecha = date.fromisoformat(fecha)
    if isinstance(hora, str): hora = time.fromisoformat(hora)
    return (datetime.combine(fecha, hora, ZONA_CURSO) - timedelta(hours=HORAS_ANTES_CURSO)).astimezone(timezone.utc)

def periodo_pago(conn, taller, horas_reserva=48):
    ahora = conn.execute('SELECT statement_timestamp() AS ahora').fetchone()['ahora']
    desde = None
    if taller.get('fecha_pago_fin'):
        apertura, fin = taller['fecha_pago_inicio'], taller['fecha_pago_fin']
        if isinstance(apertura, str): apertura = date.fromisoformat(apertura)
        if isinstance(fin, str): fin = date.fromisoformat(fin)
        desde = datetime.combine(apertura, time.min, ZONA_CURSO).astimezone(timezone.utc)
        hasta = datetime.combine(fin + timedelta(days=1), time.min, ZONA_CURSO).astimezone(timezone.utc)
    else:
        hasta = ahora + timedelta(hours=horas_reserva)
    cierre = cierre_curso(taller)
    if cierre is not None: hasta = min(hasta, cierre)
    if hasta <= ahora:
        raise HTTPException(409, 'El periodo de pago de esta actividad ya terminó.')
    if desde is not None and desde >= hasta:
        raise HTTPException(409, 'El periodo de pago no tiene horas disponibles antes del cierre del curso.')
    return desde, hasta
