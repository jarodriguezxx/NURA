"""Cola de retiro de Meet, sin conexiones ni eventos reales."""
import unittest
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock
from uuid import UUID

from app.retiros_meet import LEASE, REINTENTO, ejecutar_pasada, finalizar, reclamar

AHORA = datetime(2030, 1, 1, 12, tzinfo=timezone.utc)
OPERACION = UUID("11111111-2222-4333-8444-555555555555")


class Resultado:
    def __init__(self, filas=None, valor=None):
        self.filas, self.valor = filas or [], valor

    def mappings(self):
        return self

    def all(self):
        return self.filas

    def scalar_one_or_none(self):
        return self.valor

    def scalar_one(self):
        return self.valor


class BaseSimulada:
    def __init__(self):
        self.calls = []
        self.commits = 0
        self.rolled_back = False
        self.estado = "retirado"

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return None

    async def execute(self, query, params):
        texto = str(query)
        self.calls.append((texto, params))
        if "FOR UPDATE SKIP LOCKED" in texto:
            return Resultado(filas=[{"id_retiro": 1, "id_cita": 5, "intentos": 1, "operacion_meet": OPERACION,
                                     "fecha_inicio": AHORA, "fecha_fin": AHORA + timedelta(hours=1),
                                     "lease_token": params["token"]}])
        if "SELECT EXISTS" in texto:
            return Resultado(valor=True)
        return Resultado(valor=self.estado)

    async def commit(self):
        self.commits += 1

    async def rollback(self):
        self.rolled_back = True


@asynccontextmanager
async def guardia_simulada(_sesiones, _id):
    yield


class RetirosTests(unittest.IsolatedAsyncioTestCase):
    async def test_reclamo_y_resultado_fuera_de_transaccion(self):
        db = BaseSimulada()
        cliente = Mock()

        def eliminar(*_args):
            self.assertEqual(db.commits, 2)
            return "retirado"

        cliente.eliminar_cita.side_effect = eliminar
        resumen = await ejecutar_pasada(lambda: db, cliente, ahora=AHORA, guardia=guardia_simulada)
        self.assertEqual(resumen, {"revisados": 1, "retirados": 1, "pendientes": 0, "lease_perdido": 0})
        self.assertEqual(db.commits, 3)
        self.assertEqual(db.calls[0][1]["hasta"], AHORA + LEASE)
        self.assertEqual(db.calls[2][1]["proximo"], AHORA + REINTENTO)
        self.assertIn("lease_token = :token", db.calls[2][0])
        self.assertIn("NOT requiere_verificacion", db.calls[2][0])

    async def test_error_y_lease_perdido_no_declaran_exito(self):
        db = BaseSimulada()
        db.estado = "pendiente"
        cliente = Mock()
        cliente.eliminar_cita.side_effect = RuntimeError("error privado")
        resumen = await ejecutar_pasada(lambda: db, cliente, ahora=AHORA, guardia=guardia_simulada)
        self.assertEqual(resumen["pendientes"], 1)
        self.assertEqual(db.calls[-1][1]["salida"], "error")
        db.estado = None
        resumen = await ejecutar_pasada(lambda: db, cliente, ahora=AHORA, guardia=guardia_simulada)
        self.assertEqual(resumen["lease_perdido"], 1)

    async def test_valida_instante_lote_y_resultado(self):
        db = BaseSimulada()
        with self.assertRaises(ValueError):
            await reclamar(db, AHORA.replace(tzinfo=None))
        with self.assertRaises(ValueError):
            await reclamar(db, AHORA, limite=6)
        retiro = (await reclamar(db, AHORA))[0]
        with self.assertRaises(ValueError):
            await finalizar(db, retiro, "otro", AHORA)
