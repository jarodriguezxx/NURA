"""Contrato de la operación de vencimiento, sin bases de datos reales."""
import unittest
from datetime import datetime, timezone

from app.solicitudes_expiracion import ejecutar_pasada, expirar_solicitudes


class Resultado:
    def scalars(self):
        return self

    def all(self):
        return [1, 2]


class BaseSimulada:
    def __init__(self):
        self.calls = []

    async def execute(self, query, params):
        self.calls.append((str(query), params))
        return Resultado()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return None

    async def commit(self):
        if getattr(self, "fallar_commit", False):
            raise OSError("fallo simulado")
        self.committed = True

    async def rollback(self):
        self.rolled_back = True


class ExpiracionTests(unittest.IsolatedAsyncioTestCase):
    async def test_expira_solo_lote_con_plazo_sin_confirmar(self):
        db = BaseSimulada()
        ahora = datetime(2030, 1, 1, tzinfo=timezone.utc)
        self.assertEqual(await expirar_solicitudes(db, ahora, limite=2), [1, 2])
        query, params = db.calls[0]
        self.assertIn("solicitud_vence IS NOT NULL", query)
        self.assertIn("FOR UPDATE SKIP LOCKED", query)
        self.assertEqual(params, {"ahora": ahora, "limite": 2})

    async def test_rechaza_lote_o_instante_invalidos(self):
        db = BaseSimulada()
        for ahora, limite in ((datetime(2030, 1, 1), 1),
                              (datetime(2030, 1, 1, tzinfo=timezone.utc), 0),
                              (datetime(2030, 1, 1, tzinfo=timezone.utc), 101)):
            with self.subTest(ahora=ahora, limite=limite), self.assertRaises(ValueError):
                await expirar_solicitudes(db, ahora, limite=limite)
        self.assertEqual(db.calls, [])

    async def test_pasada_confirma_o_revierte(self):
        db = BaseSimulada()
        ahora = datetime(2030, 1, 1, tzinfo=timezone.utc)
        self.assertEqual(await ejecutar_pasada(lambda: db, ahora=ahora), [1, 2])
        self.assertTrue(db.committed)
        db.fallar_commit = True
        with self.assertRaises(OSError):
            await ejecutar_pasada(lambda: db, ahora=ahora)
        self.assertTrue(db.rolled_back)
