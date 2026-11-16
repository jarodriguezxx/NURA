"""El bloqueo lógico no termina mientras un hilo HTTP siga ejecutándose."""
import asyncio
from threading import Event
import unittest

from app.meet_lock import llamar_en_hilo


class MeetLockTests(unittest.IsolatedAsyncioTestCase):
    async def test_cancelacion_espera_a_que_termine_el_hilo(self):
        iniciado, liberar = Event(), Event()

        def llamada():
            iniciado.set()
            liberar.wait(timeout=5)
            return "respuesta"

        tarea = asyncio.create_task(llamar_en_hilo(llamada))
        try:
            self.assertTrue(await asyncio.to_thread(iniciado.wait, 2))
            tarea.cancel()
            await asyncio.sleep(0)
            self.assertFalse(tarea.done())
            liberar.set()
            with self.assertRaises(asyncio.CancelledError):
                await asyncio.wait_for(tarea, 2)
        finally:
            liberar.set()
