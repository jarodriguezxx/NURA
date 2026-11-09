"""Cola persistente de preparación de Meet.

El alquiler (lease) se confirma antes de llamar a Google para no mantener
transacciones abiertas durante la red. Nunca se confirma una cita sin enlace
válido; las operaciones inciertas conservan su UUID/evento para recuperación.
"""
import asyncio
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import text

PREPARACION_MAXIMA = timedelta(minutes=10)
LEASE = timedelta(seconds=45)
MAX_LOTE = 5


@dataclass(frozen=True)
class Preparacion:
    id_cita: int
    operacion_meet: object
    inicio: datetime
    fin: datetime
    intentos: int
    evento_meet: str | None


def _preparaciones(filas):
    return [Preparacion(fila["id_cita"], fila["operacion_meet"], fila["fecha_inicio"],
                        fila["fecha_fin"], fila["intentos_meet"], fila["evento_meet"])
            for fila in filas]


async def reclamar(db, ahora, *, vencidas, limite=MAX_LOTE):
    """Toma un lote con SKIP LOCKED y devuelve el lease al confirmar fuera de aquí."""
    corte = ahora - PREPARACION_MAXIMA
    filtro = "preparando_desde <= :corte" if vencidas else "preparando_desde > :corte"
    filas = (await db.execute(text(f"""
        UPDATE public.cita SET meet_lease_hasta = :hasta
        WHERE id_cita IN (
            SELECT id_cita FROM public.cita
            WHERE estado = 'preparando'
              AND {filtro}
              AND (meet_lease_hasta IS NULL OR meet_lease_hasta <= :ahora)
            ORDER BY preparando_desde, id_cita
            LIMIT :lote
            FOR UPDATE SKIP LOCKED
        )
        RETURNING id_cita, operacion_meet, fecha_inicio, fecha_fin,
                  intentos_meet, evento_meet
    """), {"ahora": ahora, "corte": corte,
            "hasta": ahora + LEASE, "lote": limite})).mappings().all()
    return _preparaciones(filas)


async def confirmar(db, preparacion, enlace, evento_id):
    resultado = await db.execute(text("""
        UPDATE public.cita
        SET estado = 'confirmada', enlace_virtual = :enlace, evento_meet = :evento,
            preparando_desde = NULL, meet_lease_hasta = NULL,
            intentos_meet = intentos_meet + 1
        WHERE id_cita = :cita AND estado = 'preparando'
        RETURNING id_cita
    """), {"enlace": enlace, "evento": evento_id, "cita": preparacion.id_cita})
    return resultado.scalar_one_or_none() is not None


async def liberar(db, preparacion, evento_id=None):
    """Cancela la preparación y libera el horario; conserva el evento si existió."""
    resultado = await db.execute(text("""
        UPDATE public.cita
        SET estado = 'cancelada',
            evento_meet = COALESCE(:evento, evento_meet),
            preparando_desde = NULL, meet_lease_hasta = NULL,
            intentos_meet = intentos_meet + 1
        WHERE id_cita = :cita AND estado = 'preparando'
        RETURNING id_cita
    """), {"evento": evento_id, "cita": preparacion.id_cita})
    return resultado.scalar_one_or_none() is not None


async def reintentar(db, preparacion):
    resultado = await db.execute(text("""
        UPDATE public.cita
        SET intentos_meet = intentos_meet + 1, meet_lease_hasta = NULL
        WHERE id_cita = :cita AND estado = 'preparando'
        RETURNING id_cita
    """), {"cita": preparacion.id_cita})
    return resultado.scalar_one_or_none() is not None


async def ejecutar_pasada(sesiones, cliente, *, ahora=None, limite=MAX_LOTE):
    """Una pasada: reclamar → cerrar → red → transacción corta de resultado."""
    ahora = ahora or datetime.now(timezone.utc)
    resumen = {"revisadas": 0, "confirmadas": 0, "canceladas": 0, "reintentos": 0}
    async with sesiones() as db:
        pendientes = await reclamar(db, ahora, vencidas=False, limite=limite)
        vencidas = await reclamar(db, ahora, vencidas=True, limite=limite)
        await db.commit()
    resumen["revisadas"] = len(pendientes) + len(vencidas)

    # Verificación final de las vencidas con evento conocido antes de liberar.
    for preparacion in vencidas:
        resultado = None
        try:
            resultado = await asyncio.to_thread(
                cliente.consultar, preparacion.operacion_meet,
                preparacion.inicio, preparacion.fin)
        except Exception:
            resultado = None
        async with sesiones() as db:
            if resultado is not None and resultado.estado == "lista":
                if await confirmar(db, preparacion, resultado.enlace, resultado.evento_id):
                    resumen["confirmadas"] += 1
            elif await liberar(db, preparacion,
                               resultado.evento_id if resultado is not None else None):
                resumen["canceladas"] += 1
            await db.commit()

    for preparacion in pendientes:
        resultado = None
        try:
            resultado = await asyncio.to_thread(
                cliente.crear, preparacion.operacion_meet,
                preparacion.inicio, preparacion.fin)
        except Exception:
            resultado = None
        async with sesiones() as db:
            if resultado is not None and resultado.estado == "lista":
                if await confirmar(db, preparacion, resultado.enlace, resultado.evento_id):
                    resumen["confirmadas"] += 1
            elif resultado is not None and resultado.estado == "fallida":
                # Fallo definitivo de Google: se libera sin esperar la ventana.
                if await liberar(db, preparacion, resultado.evento_id):
                    resumen["canceladas"] += 1
            elif await reintentar(db, preparacion):
                resumen["reintentos"] += 1
            await db.commit()
    return resumen
