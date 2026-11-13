"""Validación y aislamiento del contrato de reagenda, con base simulada."""
import unittest
from uuid import UUID

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_db
from app.main import app
from app.reagendas import validar_evento_original
from app.security import AgendaIdentity, agenda_identity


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


class ReagendasTests(unittest.TestCase):
    def setUp(self):
        self.db = BaseSimulada()
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[agenda_identity] = lambda: AgendaIdentity("paciente", 8, patient_id=83)
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()

    def test_solicitud_valida_instante_y_no_acepta_ids_ajenos(self):
        ruta = "/api/agenda/citas/1/reagendas"
        for body in ({"inicio_utc": "2045-01-01T12:00:00"},
                     {"inicio_utc": "2045-01-01T12:00:00Z", "id_paciente": 99}, {}):
            with self.subTest(body=body):
                self.assertEqual(self.client.post(ruta, json=body).status_code, 422)
        self.assertEqual(self.db.calls, [])

    def test_recurso_ajeno_y_fallo_de_base_no_declaran_exito(self):
        ruta = "/api/agenda/citas/1/reagendas"
        datos = {"inicio_utc": "2045-01-01T12:00:00Z"}
        self.assertEqual(self.client.post(ruta, json=datos).status_code, 404)
        self.assertEqual(self.client.post("/api/agenda/reagendas/1/aceptar").status_code, 404)
        self.db.fallar = True
        self.assertEqual(self.client.post(ruta, json=datos).status_code, 503)
        self.assertEqual(self.client.post("/api/agenda/reagendas/1/rechazar").status_code, 503)
        self.assertTrue(self.db.revertido)

    def test_evento_original_virtual_requiere_identidad_verificable(self):
        operacion = UUID("11111111-2222-4333-8444-555555555555")
        fila = {"operacion_meet": operacion, "evento_meet": "nura" + operacion.hex,
                "enlace_virtual": "https://meet.google.com/abc-defg-hij"}
        self.assertEqual(validar_evento_original(fila), operacion)
        for cambio in ({"operacion_meet": None}, {"evento_meet": "ajeno"}, {"enlace_virtual": None}):
            with self.subTest(cambio=cambio), self.assertRaises(HTTPException) as error:
                validar_evento_original({**fila, **cambio})
            self.assertEqual(error.exception.status_code, 409)
