"""Exclusión por cita para operaciones externas Meet, sin transacción de red."""
import asyncio
from contextlib import asynccontextmanager

from sqlalchemy import text


async def llamar_en_hilo(funcion, *argumentos):
    """No suelta el bloqueo mientras un hilo HTTP siga activo al cancelar la tarea."""
    tarea = asyncio.create_task(asyncio.to_thread(funcion, *argumentos))
    try:
        return await asyncio.shield(tarea)
    except asyncio.CancelledError:
        while not tarea.done():
            try:
                await asyncio.shield(tarea)
            except asyncio.CancelledError:
                continue
            except Exception:
                break
        if tarea.done() and not tarea.cancelled():
            tarea.exception()  # Consumir cualquier error antes de propagar la cancelación.
        raise


@asynccontextmanager
async def bloquear_evento(sesiones, id_cita):
    """Conserva una conexión dedicada y un advisory lock de sesión entre llamadas.

    La transacción que adquiere el lock se confirma antes de acceder a Google.
    Si no es posible liberarlo, se invalida la conexión para no devolverla al pool.
    """
    engine = sesiones.kw["bind"]
    async with engine.connect() as conexion:
        try:
            await conexion.execute(text("SELECT pg_advisory_lock(73645, :id)"), {"id": id_cita})
            await conexion.commit()
        except BaseException:
            await conexion.invalidate()
            raise
        try:
            yield
        finally:
            try:
                await conexion.execute(text("SELECT pg_advisory_unlock(73645, :id)"), {"id": id_cita})
                await conexion.commit()
            except BaseException:
                await conexion.invalidate()
                raise
