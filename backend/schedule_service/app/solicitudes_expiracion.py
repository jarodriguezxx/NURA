"""Vencimiento transaccional de solicitudes nuevas, independiente de Google."""
from datetime import datetime, timezone

from sqlalchemy import text
from app.cambios_franja_estado import descartar_por_reagendas

MAX_LOTE = 100


async def expirar_solicitudes(db, ahora: datetime, *, limite: int = MAX_LOTE):
    """Cancela un lote vencido; el llamador confirma o revierte la transacción.

    Las citas pendientes antiguas sin vencimiento explícito no se modifican.
    Los bloqueos impiden carreras con futuras operaciones sobre la misma fila.
    """
    if ahora.utcoffset() is None or not 1 <= limite <= MAX_LOTE:
        raise ValueError("Se requiere un instante con zona y un lote entre 1 y 100.")
    result = await db.execute(text("""
        UPDATE public.cita SET estado = 'cancelada', solicitud_vence = NULL
        WHERE id_cita IN (
            SELECT id_cita FROM public.cita
            WHERE estado = 'pendiente' AND solicitud_vence IS NOT NULL
              AND solicitud_vence <= :ahora
            ORDER BY solicitud_vence, id_cita
            LIMIT :limite
            FOR UPDATE SKIP LOCKED
        )
        RETURNING id_cita
    """), {"ahora": ahora, "limite": limite})
    ids = list(result.scalars().all())
    if ids:
        reagendas = await db.execute(text("""
            UPDATE public.reagenda_cita SET estado='vencida'
            WHERE estado='pendiente' AND id_cita_propuesta = ANY(CAST(:ids AS integer[]))
            RETURNING id_reagenda
        """), {"ids": ids})
        await descartar_por_reagendas(db, list(reagendas.scalars().all()))
    return ids


async def ejecutar_pasada(sesiones, *, ahora=None, limite=MAX_LOTE):
    """Confirma un lote completo; una excepción revierte la transacción."""
    ahora = ahora or datetime.now(timezone.utc)
    async with sesiones() as db:
        try:
            identificadores = await expirar_solicitudes(db, ahora, limite=limite)
            await db.commit()
        except Exception:
            await db.rollback()
            raise
    return identificadores


async def expirar_pagos(db, ahora: datetime, *, limite: int = MAX_LOTE):
    """Libera las citas cuya reserva de pago venció; el llamador controla la transacción."""
    if ahora.utcoffset() is None or not 1 <= limite <= MAX_LOTE:
        raise ValueError("Se requiere un instante con zona y un lote entre 1 y 100.")
    result = await db.execute(text("""
        UPDATE public.cita SET estado='cancelada', estado_pago='cancelado', pago_vence=NULL
        WHERE id_cita IN (
            SELECT id_cita FROM public.cita
            WHERE estado='pendiente_pago' AND pago_vence <= :ahora
            ORDER BY pago_vence,id_cita LIMIT :limite FOR UPDATE SKIP LOCKED
        )
        RETURNING id_cita
    """), {"ahora": ahora, "limite": limite})
    return list(result.scalars().all())


async def ejecutar_pasada_pagos(sesiones, *, ahora=None, limite=MAX_LOTE):
    ahora = ahora or datetime.now(timezone.utc)
    async with sesiones() as db:
        try:
            identificadores = await expirar_pagos(db, ahora, limite=limite)
            await db.commit()
        except Exception:
            await db.rollback()
            raise
    return identificadores
