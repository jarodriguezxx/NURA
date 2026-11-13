"""Transiciones compartidas de cambios de franja ligados a reagendas."""
from sqlalchemy import text


async def descartar_por_reagendas(db, ids):
    if not ids:
        return
    await db.execute(text("""
        UPDATE public.cambio_franja SET estado='descartado',limpieza_pendiente=true
        WHERE estado='pendiente' AND id_cambio IN (
            SELECT id_cambio FROM public.cambio_franja_cita
            WHERE id_reagenda=ANY(CAST(:ids AS bigint[]))
        )
    """), {"ids": ids})
