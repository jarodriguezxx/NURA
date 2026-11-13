"""Validación y autorización de excepciones con bases simuladas."""
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.database import get_auth_db, get_db
from app.main import app
from test.test_security import Database, KEY, Result, token


class ExceptionResult(Result):
    def scalar_one_or_none(self):
        return self.row

    def all(self):
        return []


class ScheduleDatabase(Database):
    async def execute(self, query, params=None):
        result = await super().execute(query, params)
        if "to_regclass" in str(query):
            return result
        return ExceptionResult(self.row)


class ExceptionTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = Database({"tipo": "Nutrióloga", "id_especialista": 31, "estado": True})
        self.schedule = ScheduleDatabase(73)
        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_db] = lambda: self.schedule
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer " + token()}

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        self.env.stop()

    def test_blocked_day_uses_authenticated_specialist(self):
        response = self.client.post("/api/agenda/excepciones", headers=self.headers,
                                    json={"fecha": "2030-01-05", "disponible": False})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), {"id_excepcion": 73})
        self.assertEqual(self.schedule.calls[-1]["id_especialista"], 31)
        self.assertTrue(self.schedule.committed)

    def test_special_hours_and_private_list(self):
        response = self.client.post("/api/agenda/excepciones", headers=self.headers,
                                    json={"fecha": "2030-01-05", "disponible": True,
                                          "hora_inicio": "09:00", "hora_fin": "11:00"})
        self.assertEqual(response.status_code, 201)
        response = self.client.get("/api/agenda/excepciones", headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.schedule.calls[-1], {"id_especialista": 31})

    def test_duplicate_conflict(self):
        self.schedule.row = None
        response = self.client.post("/api/agenda/excepciones", headers=self.headers,
                                    json={"fecha": "2030-01-05", "disponible": False})
        self.assertEqual(response.status_code, 409)
        self.assertFalse(self.schedule.committed)

    def test_invalid_input(self):
        for body in (
            {"fecha": "no-fecha", "disponible": False},
            {"fecha": "2030-01-05", "disponible": "false"},
            {"fecha": "2030-01-05", "disponible": False, "hora_inicio": "09:00"},
            {"fecha": "2030-01-05", "disponible": True, "hora_inicio": "09:00"},
            {"fecha": "2030-01-05", "disponible": True, "hora_inicio": "11:00", "hora_fin": "09:00"},
            {"fecha": "2030-01-05", "disponible": True, "hora_inicio": "09:00Z", "hora_fin": "11:00Z"},
            {"fecha": "2030-01-05", "disponible": False, "id_especialista": 32},
            {"fecha": "2030-01-05", "disponible": False, "motivo": "x" * 256},
        ):
            with self.subTest(body=body):
                self.assertEqual(self.client.post("/api/agenda/excepciones", headers=self.headers, json=body).status_code, 422)
        self.assertEqual(self.schedule.calls, [])

    def test_unauthorized_and_database_failure(self):
        body = {"fecha": "2030-01-05", "disponible": False}
        self.assertEqual(self.client.post("/api/agenda/excepciones", json=body).status_code, 401)
        self.assertEqual(self.client.get("/api/agenda/excepciones").status_code, 401)
        self.auth.row = {"tipo": "Paciente", "id_especialista": None, "estado": None}
        self.assertEqual(self.client.get("/api/agenda/excepciones", headers=self.headers).status_code, 403)
        self.auth.row = {"tipo": "Nutrióloga", "id_especialista": 31, "estado": True}
        self.schedule.fail = True
        self.assertEqual(self.client.post("/api/agenda/excepciones", headers=self.headers, json=body).status_code, 503)
        self.assertEqual(self.client.get("/api/agenda/excepciones", headers=self.headers).status_code, 503)


if __name__ == "__main__":
    unittest.main()
