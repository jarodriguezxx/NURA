"""Pruebas de la dependencia de identidad del paciente con bases simuladas."""
import os
import unittest
from unittest.mock import patch

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.database import get_auth_db, get_patients_db
from app.security import Patient, patient_identity
from test.test_security import Database, KEY, Result, token


class PatientResult(Result):
    def all(self):
        return self.row


class PatientsDatabase(Database):
    async def execute(self, query, params=None):
        await super().execute(query, params)
        return PatientResult(self.row)


class PatientIdentityTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = Database({"tipo": "Paciente"})
        self.patients = PatientsDatabase([{"id_paciente": 83}])
        app = FastAPI()

        @app.get("/test-identity")
        async def endpoint(identity: Patient = Depends(patient_identity)):
            return {"user_id": identity.user_id, "patient_id": identity.patient_id}

        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_patients_db] = lambda: self.patients
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        self.env.stop()

    def request(self, value=None):
        headers = {"Authorization": f"Bearer {value}"} if value else {}
        return self.client.get("/test-identity", headers=headers)

    def test_existing_patient_is_mapped_from_signed_user_id(self):
        response = self.request(token(sub="7", role="Paciente"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"user_id": 7, "patient_id": 83})
        self.assertEqual([call for call in self.auth.calls if call is not None], [{"user_id": 7}])
        self.assertEqual(self.patients.calls, [{"user_id": 7}])

    def test_missing_and_duplicate_links_fail_closed(self):
        for rows in ([], [{"id_paciente": 83}, {"id_paciente": 84}]):
            with self.subTest(rows=rows):
                self.patients.row = rows
                self.assertEqual(self.request(token(role="Paciente")).status_code, 409)

    def test_wrong_role_and_missing_user(self):
        self.auth.row = None
        self.assertEqual(self.request(token(role="Paciente")).status_code, 401)
        self.auth.row = {"tipo": "Nutrióloga"}
        self.assertEqual(self.request(token(role="Paciente")).status_code, 403)
        self.auth.row = {"tipo": "Paciente"}
        self.assertEqual(self.request(token(role="Nutrióloga")).status_code, 403)
        self.assertEqual(self.patients.calls, [])

    def test_invalid_tokens_are_rejected(self):
        for value in (None, "invalido", token(role="Paciente", expired=True),
                      token(role="Paciente", sub="demo@example.test"), token(role="Admin")):
            with self.subTest(value=value):
                self.assertEqual(self.request(value).status_code, 401)
        self.assertEqual(self.patients.calls, [])

    def test_missing_secret_and_database_failures(self):
        with patch.dict(os.environ, {"JWT_SECRET": ""}):
            self.assertEqual(self.request(token(role="Paciente")).status_code, 503)
        self.auth.fail = True
        self.assertEqual(self.request(token(role="Paciente")).status_code, 503)
        self.auth.fail = False
        self.patients.fail = True
        self.assertEqual(self.request(token(role="Paciente")).status_code, 503)


if __name__ == "__main__":
    unittest.main()
