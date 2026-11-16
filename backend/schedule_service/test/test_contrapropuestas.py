"""Validación HTTP y errores de las contrapropuestas sin base real."""
import unittest

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_db
from app.main import app
from app.security import Patient, Specialist, patient_identity, specialist_identity


class Resultado:
    def mappings(self):
        return self

    def one_or_none(self):
        return None


class BaseSimulada:
    def __init__(self):
        self.calls = []
        self.fallar = False
        self.revertido = False

    async def execute(self, query, params):
        self.calls.append((str(query), params))
        if self.fallar:
            raise SQLAlchemyError("error sintético")
        return Resultado()

    async def rollback(self):
        self.revertido = True


class ContrapropuestasTests(unittest.TestCase):
    def setUp(self):
        self.db = BaseSimulada()
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[specialist_identity] = lambda: Specialist(7, 31)
        app.dependency_overrides[patient_identity] = lambda: Patient(8, 83)
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()

    def test_rechazo_exige_motivo_tipo_e_instante_con_zona(self):
        ruta = "/api/agenda/citas/1/rechazar"
        base = {"motivo": "Agenda", "tipo": "manual", "inicio_utc": "2040-01-01T12:00:00Z"}
        for cambio in ({"motivo": "  "}, {"motivo": "x" * 501}, {"tipo": "otro"},
                       {"inicio_utc": "2040-01-01T12:00:00"}, {"id_paciente": 99}):
            with self.subTest(cambio=cambio):
                self.assertEqual(self.client.post(ruta, json={**base, **cambio}).status_code, 422)
        self.assertEqual(self.db.calls, [])

    def test_recursos_ajenos_y_errores_fallan_cerrados(self):
        ruta = "/api/agenda/citas/1/rechazar"
        datos = {"motivo": "Agenda", "tipo": "manual", "inicio_utc": "2040-01-01T12:00:00Z"}
        self.assertEqual(self.client.post(ruta, json=datos).status_code, 404)
        self.assertEqual(self.client.post("/api/agenda/contrapropuestas/2/aceptar").status_code, 404)
        self.db.fallar = True
        self.assertEqual(self.client.post(ruta, json=datos).status_code, 503)
        self.assertEqual(self.client.post("/api/agenda/contrapropuestas/2/rechazar").status_code, 503)
        self.assertTrue(self.db.revertido)
