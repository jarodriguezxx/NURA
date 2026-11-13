"""El worker procesa preparación y retiros sin usar servicios externos."""
import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import AsyncMock, patch

from worker_meet import bucle


class WorkerMeetTests(unittest.IsolatedAsyncioTestCase):
    async def test_una_pasada_procesa_ambas_colas(self):
        preparaciones = {"revisadas": 0, "confirmadas": 0, "canceladas": 0, "reintentos": 0}
        retiros = {"revisados": 0, "retirados": 0, "pendientes": 0, "lease_perdido": 0}
        cliente = object()
        with patch("worker_meet.ejecutar_pasada", new=AsyncMock(return_value=preparaciones)) as preparar, \
             patch("worker_meet.ejecutar_retiros", new=AsyncMock(return_value=retiros)) as retirar, \
             redirect_stdout(StringIO()):
            await bucle(cliente, 20, True)
        self.assertIs(preparar.await_args.args[1], cliente)
        self.assertIs(retirar.await_args.args[1], cliente)
        preparar.assert_awaited_once()
        retirar.assert_awaited_once()
