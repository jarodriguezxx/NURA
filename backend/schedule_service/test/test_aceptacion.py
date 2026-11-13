"""Aceptación de solicitudes propias con base y reloj simulados."""
import unittest
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.citas import reloj_aceptacion
from app.database import get_db
from app.main import app
from app.security import Specialist, specialist_identity


class Resultado:
    def __init__(self, fila):
        self.fila = fila

    def mappings(self):
        return self

    def one_or_none(self):
        return self.fila


class BaseSimulada:
    def __init__(self, fila):
        self.fila = fila
        self.calls = []
        self.fallar = False
        self.fallar_commit = False
        self.confirmado = False
        self.revertido = False

    async def execute(self, query, params):
        if self.fallar:
            raise SQLAlchemyError("fallo simulado")
        self.calls.append((str(query), params))
        return Resultado(self.fila)

    async def commit(self):
        if self.fallar_commit:
            raise SQLAlchemyError("fallo simulado")
        self.confirmado = True

    async def rollback(self):
        self.revertido = True


class AceptacionTests(unittest.TestCase):
    def setUp(self):
        self.ahora = datetime(2030, 1, 1, 13, tzinfo=timezone.utc)
        self.fila = {"estado": "pendiente", "modalidad": "presencial", "precio_centavos": 0,
                     "fecha_inicio": self.ahora + timedelta(hours=3),
                     "solicitud_vence": self.ahora + timedelta(hours=1),
                     "es_contrapropuesta": False, "es_reagenda": False,
                     "operacion_meet": None, "evento_meet": None, "enlace_virtual": None}
        self.db = BaseSimulada(self.fila)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[specialist_identity] = lambda: Specialist(user_id=7, specialist_id=31)
        app.dependency_overrides[reloj_aceptacion] = lambda: lambda: self.ahora
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()

    def aceptar(self):
        return self.client.post("/api/agenda/citas/101/aceptar")

    def test_presencial_se_confirma_y_filtra_por_identidad(self):
        r = self.aceptar()
        self.assertEqual(r.json(), {"id_cita": 101, "estado": "confirmada"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("FOR UPDATE", self.db.calls[0][0])
        self.assertEqual(self.db.calls[0][1]["especialista"], 31)
        self.assertIsNone(self.db.calls[1][1]["operacion"])
        self.assertTrue(self.db.confirmado)

    def test_virtual_prepara_meet_sin_enlace(self):
        self.fila["modalidad"] = "virtual"
        r = self.aceptar()
        self.assertEqual(r.json()["estado"], "preparando")
        self.assertIsInstance(self.db.calls[1][1]["operacion"], UUID)
        self.assertEqual(self.db.calls[1][1]["preparando"], self.ahora)

    def test_rechaza_vencida_iniciada_antigua_y_estado_invalido(self):
        for cambio in ({"solicitud_vence": self.ahora}, {"fecha_inicio": self.ahora},
                       {"solicitud_vence": None}, {"estado": "confirmada"}, {"es_contrapropuesta": True},
                       {"es_reagenda": True},
                       {"modalidad": "virtual", "evento_meet": "existente"}):
            with self.subTest(cambio=cambio):
                original = dict(self.fila)
                self.fila.update(cambio)
                self.assertEqual(self.aceptar().status_code, 409)
                self.fila.clear()
                self.fila.update(original)
        self.assertFalse(any("UPDATE public.cita" in sql for sql, _ in self.db.calls))

    def test_ausente_y_error_de_commit_no_informan_exito(self):
        self.db.fila = None
        self.assertEqual(self.aceptar().status_code, 404)
        self.db.fila = self.fila
        self.db.fallar_commit = True
        self.assertEqual(self.aceptar().status_code, 503)
        self.assertTrue(self.db.revertido)
        self.assertFalse(self.db.confirmado)


if __name__ == "__main__":
    unittest.main()
