"""Pruebas de autorización HTTP sin acceder a bases de datos reales."""
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import jwt
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_auth_db, get_db
from app.main import app

KEY = "clave-local-sintetica-de-prueba-32-caracteres"
BODY = {"id_especialista": 31, "fecha_inicio": "2026-01-01", "fecha_fin": "2026-12-31",
        "dia_semana": 1, "hora_inicio": "09:00", "hora_fin": "10:00", "duracion_minutos": 60}


class Result:
    def __init__(self, row):
        self.row = row

    def mappings(self):
        return self

    def one_or_none(self):
        return self.row

    def scalar_one(self):
        return 42

    def scalar_one_or_none(self):
        return self.row

    def all(self):
        return []


class Database:
    def __init__(self, row=None, fail=False):
        self.row = row
        self.fail = fail
        self.calls = []
        self.committed = False

    async def execute(self, query, params=None):
        self.calls.append(params)
        if self.fail:
            raise SQLAlchemyError("error simulado")
        if "to_regclass" in str(query):
            return Result(None)
        return Result(self.row)

    async def commit(self):
        self.committed = True

    async def rollback(self):
        pass


def token(sub="7", role="Nutrióloga", key=KEY, expired=False):
    return jwt.encode({"sub": sub, "rol": role,
                       "exp": datetime.now(timezone.utc) + timedelta(seconds=-1 if expired else 300)},
                      key, algorithm="HS256")


class SecurityTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = Database({"tipo": "Nutrióloga", "id_especialista": 31, "estado": True})
        self.schedule = Database()
        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_db] = lambda: self.schedule
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        self.env.stop()

    def post(self, value=None, body=BODY):
        headers = {"Authorization": f"Bearer {value}"} if value else {}
        return self.client.post("/api/agenda/disponibilidad", json=body, headers=headers)

    def test_valid_specialist_uses_database_mapping(self):
        response = self.post(token())
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.auth.calls[0], {"user_id": 7})
        self.assertEqual(self.schedule.calls[-1]["id_especialista"], 31)
        self.assertTrue(self.schedule.committed)

    def test_invalid_tokens_fail_closed(self):
        for value in (None, "invalido", token(key="otra-clave-sintetica-distinta-de-32-bytes"), token(expired=True),
                      token(sub="demo@example.test"), token(role="Admin"), token(sub="0")):
            with self.subTest(value=value):
                self.assertEqual(self.post(value).status_code, 401)
        self.assertEqual(self.schedule.calls, [])

    def test_missing_secret_fails_closed(self):
        with patch.dict(os.environ, {"JWT_SECRET": ""}):
            self.assertEqual(self.post(token()).status_code, 503)

    def test_own_and_other_agendas(self):
        headers = {"Authorization": f"Bearer {token()}"}
        self.assertEqual(self.client.get("/api/agenda/disponibilidad/31", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/agenda/disponibilidad/32", headers=headers).status_code, 403)
        self.assertEqual(self.post(token(), {**BODY, "id_especialista": 32}).status_code, 403)

    def test_missing_inactive_and_patient(self):
        for row, status in ((None, 401),
                            ({"tipo": "Nutrióloga", "id_especialista": 31, "estado": False}, 403),
                            ({"tipo": "Paciente", "id_especialista": None, "estado": None}, 403)):
            with self.subTest(row=row):
                self.auth.row = row
                self.assertEqual(self.post(token()).status_code, status)

    def test_stale_role_cannot_gain_specialist_access(self):
        self.assertEqual(self.post(token(role="Paciente")).status_code, 403)
        self.assertEqual(self.schedule.calls, [])

    def test_auth_database_failure(self):
        self.auth.fail = True
        self.assertEqual(self.post(token()).status_code, 503)
        self.assertEqual(self.schedule.calls, [])


if __name__ == "__main__":
    unittest.main()
