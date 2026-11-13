"""Contrato HTTP del consultorio propio con persistencia simulada."""
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_auth_db, get_db
from app.main import app
from test.test_security import Database, KEY, token


class Resultado:
    def __init__(self, fila):
        self.fila = fila

    def mappings(self):
        return self

    def one_or_none(self):
        return self.fila


class BaseSimulada:
    def __init__(self):
        self.filas = {}
        self.error = False
        self.error_commit = False
        self.rollback_realizado = False
        self.pendiente = None

    async def execute(self, query, params):
        if self.error:
            raise SQLAlchemyError("error simulado")
        if "INSERT" in str(query):
            self.pendiente = (params["id"], {"ubicacion": params["ubicacion"],
                                             "direccion": params["direccion"]})
            return Resultado(None)
        return Resultado(self.filas.get(params["id"]))

    async def commit(self):
        if self.error_commit:
            raise SQLAlchemyError("error simulado")
        identificador, datos = self.pendiente
        self.filas[identificador] = datos
        self.pendiente = None

    async def rollback(self):
        self.rollback_realizado = True
        self.pendiente = None


class ConsultorioTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = Database({"tipo": "Nutrióloga", "id_especialista": 31, "estado": True})
        self.db = BaseSimulada()
        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer " + token()}

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        self.env.stop()

    def test_configura_consulta_y_aisla_especialistas(self):
        ruta = "/api/agenda/consultorio"
        self.assertIsNone(self.client.get(ruta, headers=self.headers).json()["consultorio"])
        r = self.client.put(ruta, headers=self.headers,
                            json={"ubicacion": " Consultorio ", "direccion": " Calle 1 "})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["consultorio"], {"ubicacion": "Consultorio", "direccion": "Calle 1"})
        self.assertEqual(self.client.get(ruta, headers=self.headers).json(), r.json())
        self.auth.row["id_especialista"] = 32
        self.assertIsNone(self.client.get(ruta, headers=self.headers).json()["consultorio"])

    def test_identidad_y_validaciones(self):
        ruta = "/api/agenda/consultorio"
        self.assertEqual(self.client.get(ruta).status_code, 401)
        for body in ({"ubicacion": " ", "direccion": "Calle"},
                     {"ubicacion": "A", "direccion": "B", "id_especialista": 32},
                     {"ubicacion": "A", "direccion": "x" * 501}):
            self.assertEqual(self.client.put(ruta, headers=self.headers, json=body).status_code, 422)
        self.auth.row = {"tipo": "Paciente", "id_especialista": None, "estado": None}
        self.assertEqual(self.client.get(ruta, headers=self.headers).status_code, 403)
        self.assertEqual(self.db.filas, {})

    def test_fallos_de_base_y_commit(self):
        ruta = "/api/agenda/consultorio"
        self.db.error = True
        self.assertEqual(self.client.get(ruta, headers=self.headers).status_code, 503)
        self.db.error = False
        self.db.error_commit = True
        respuesta = self.client.put(ruta, headers=self.headers,
                                    json={"ubicacion": "A", "direccion": "B"})
        self.assertEqual(respuesta.status_code, 503)
        self.assertTrue(self.db.rollback_realizado)
        self.assertEqual(self.db.filas, {})


if __name__ == "__main__":
    unittest.main()
