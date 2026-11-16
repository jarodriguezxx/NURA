"""Cola de Meet con bases y cliente simulados; nunca llama a Google."""
import asyncio
import unittest
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from unittest.mock import Mock
from uuid import UUID

from app.google_meet import ResultadoMeet
from app.meet_queue import (LEASE, MAX_LOTE, PREPARACION_MAXIMA, confirmar,
                            ejecutar_pasada, liberar, reclamar)

AHORA = datetime(2030, 1, 1, 15, tzinfo=timezone.utc)
FIN = datetime(2030, 1, 1, 16, tzinfo=timezone.utc)
OPERACION = UUID("11111111-2222-4333-8444-555555555555")
ENLACE = "https://meet.google.com/abc-defg-hij"


class Result:
    def __init__(self, rows=None, scalar=None):
        self.rows = rows or []
        self.scalar = scalar

    def mappings(self):
        return self

    def scalars(self):
        return self

    def all(self):
        return self.rows

    def scalar_one_or_none(self):
        return self.scalar

    def scalar_one(self):
        return self.scalar

    def one_or_none(self):
        return self.scalar


def preparacion(id_cita=1, evento=None, intentos=0):
    return {"id_cita": id_cita, "operacion_meet": OPERACION,
            "fecha_inicio": AHORA, "fecha_fin": FIN,
            "intentos_meet": intentos, "evento_meet": evento}


class QueueDB:
    def __init__(self, pendientes=(), vencidas=(), afectadas=True):
        self.pendientes = list(pendientes)
        self.vencidas = list(vencidas)
        self.afectadas = afectadas
        self.calls = []
        self.commits = 0
        self.vigente = True

    async def execute(self, query, params=None):
        q = str(query)
        self.calls.append((q, params))
        if "SET meet_lease_hasta" in q and "RETURNING id_cita" in q:
            return Result(rows=self.vencidas if "preparando_desde <= :corte" in q
                          else self.pendientes)
        if "SELECT EXISTS" in q:
            return Result(scalar=self.vigente)
        if "SELECT id_reagenda,id_cita_original,estado" in q:
            return Result()
        valor = 1 if self.afectadas else None
        if "SET estado = 'confirmada'" in q:
            return Result(scalar=valor)
        if "SET estado = 'cancelada'" in q:
            return Result(scalar=valor)
        if "SET intentos_meet" in q:
            return Result(scalar=valor)
        if "INSERT INTO public.retiro_evento_meet" in q:
            return Result()
        if "UPDATE public.reagenda_cita" in q:
            return Result()
        raise AssertionError(f"Consulta inesperada: {q}")

    async def commit(self):
        self.commits += 1

    def acciones(self):
        return [q for q, _ in self.calls if "SET estado" in q or "SET intentos_meet" in q]


class Contexto:
    def __init__(self, db):
        self.db = db

    async def __aenter__(self):
        return self.db

    async def __aexit__(self, *args):
        return False


@asynccontextmanager
async def guardia_simulada(_sesiones, _id):
    yield


def pasada(db, cliente):
    return asyncio.run(ejecutar_pasada(lambda: Contexto(db), cliente, ahora=AHORA, guardia=guardia_simulada))


def cliente(crear=None, consultar=None):
    fake = Mock()
    fake.crear.side_effect = crear or (lambda *args: ResultadoMeet("evento", "pendiente"))
    fake.consultar.side_effect = consultar or (lambda *args: ResultadoMeet("evento", "pendiente"))
    return fake


class MeetQueueTests(unittest.TestCase):
    def test_confirmar_solo_con_enlace_listo(self):
        db = QueueDB(pendientes=[preparacion()])
        resumen = pasada(db, cliente(crear=lambda *a: ResultadoMeet("evento", "lista", ENLACE)))
        self.assertEqual(resumen["confirmadas"], 1)
        self.assertEqual(resumen["canceladas"], 0)
        self.assertEqual(len(db.acciones()), 1)
        self.assertIn("SET estado = 'confirmada'", db.acciones()[0])
        confirm = next(p for q, p in db.calls if "SET estado = 'confirmada'" in q)
        self.assertEqual(confirm["enlace"], ENLACE)
        self.assertEqual(confirm["evento"], "evento")

    def test_fallo_definitivo_libera_sin_esperar(self):
        db = QueueDB(pendientes=[preparacion()])
        resumen = pasada(db, cliente(crear=lambda *a: ResultadoMeet("evento", "fallida")))
        self.assertEqual(resumen["canceladas"], 1)
        self.assertIn("SET estado = 'cancelada'", db.acciones()[0])
        self.assertTrue(any("INSERT INTO public.retiro_evento_meet" in q for q, _ in db.calls))

    def test_pendiente_o_error_reintenta_sin_liberar(self):
        for efecto in (lambda *a: ResultadoMeet("evento", "pendiente"),
                       RuntimeError("sin red")):
            with self.subTest(efecto=efecto):
                db = QueueDB(pendientes=[preparacion()])
                resumen = pasada(db, cliente(crear=efecto))
                self.assertEqual(resumen["reintentos"], 1)
                self.assertEqual(resumen["canceladas"], 0)
                self.assertIn("SET intentos_meet", db.acciones()[0])

    def test_vencida_verifica_antes_de_cancelar(self):
        db = QueueDB(vencidas=[preparacion(evento="evento-previo")])
        resumen = pasada(db, cliente(consultar=lambda *a: ResultadoMeet(
            "evento-previo", "lista", ENLACE)))
        self.assertEqual(resumen["confirmadas"], 1)
        self.assertIn("SET estado = 'confirmada'", db.acciones()[0])

    def test_vencida_pendiente_o_error_libera_el_horario(self):
        for efecto in (lambda *a: ResultadoMeet("evento-previo", "pendiente"),
                       RuntimeError("sin red")):
            with self.subTest(efecto=efecto):
                db = QueueDB(vencidas=[preparacion(evento="evento-previo")])
                resumen = pasada(db, cliente(consultar=efecto))
                self.assertEqual(resumen["canceladas"], 1)
                self.assertIn("SET estado = 'cancelada'", db.acciones()[0])

    def test_no_reclama_confirmadas_ni_bloqueadas(self):
        db = QueueDB()
        resumen = pasada(db, cliente())
        self.assertEqual(resumen["revisadas"], 0)
        reclamos = [q for q, _ in db.calls if "SET meet_lease_hasta" in q]
        self.assertEqual(len(reclamos), 2)
        for query in reclamos:
            self.assertIn("estado = 'preparando'", query)
            self.assertIn("FOR UPDATE SKIP LOCKED", query)
            self.assertIn("preparando_desde <= :ahora", query)

    def test_reclamar_usa_corte_lote_y_lease(self):
        db = QueueDB(pendientes=[preparacion()])
        pendientes = asyncio.run(reclamar(db, AHORA, vencidas=False, limite=3))
        self.assertEqual(len(pendientes), 1)
        params = db.calls[-1][1]
        self.assertEqual(params["corte"], AHORA - PREPARACION_MAXIMA)
        self.assertEqual(params["hasta"], AHORA + LEASE)
        self.assertEqual(params["lote"], 3)
        self.assertEqual(MAX_LOTE, 5)

    def test_descarta_cambios_si_la_cita_ya_no_esta_preparando(self):
        db = QueueDB(pendientes=[preparacion()], afectadas=False)
        resumen = pasada(db, cliente(crear=lambda *a: ResultadoMeet("evento", "lista", ENLACE)))
        self.assertEqual(resumen["confirmadas"], 0)
        self.assertEqual(resumen["reintentos"], 0)

    def test_no_llama_google_si_la_cita_dejo_de_prepararse(self):
        db = QueueDB(pendientes=[preparacion()])
        db.vigente = False
        fake = cliente()
        pasada(db, fake)
        fake.crear.assert_not_called()
        self.assertEqual(db.acciones(), [])

    def test_confirmar_y_liberar_respetan_el_estado(self):
        db = QueueDB(pendientes=[preparacion()], afectadas=False)
        preparada = asyncio.run(reclamar(db, AHORA, vencidas=False))[0]
        self.assertFalse(asyncio.run(confirmar(db, preparada, ENLACE, "evento")))
        db.afectadas = True
        self.assertTrue(asyncio.run(confirmar(db, preparada, ENLACE, "evento")))
        self.assertTrue(asyncio.run(liberar(db, preparada)))


if __name__ == "__main__":
    unittest.main()
