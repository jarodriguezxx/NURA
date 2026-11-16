"""Contrato de consulta y autorización con bases simuladas."""
import os
import unittest
from datetime import date, datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from app.database import get_auth_db, get_db, get_patients_db
from app.horarios import instante_actual, rango_consulta
from app.main import app
from test.test_patient_identity import PatientsDatabase
from test.test_security import Database, KEY, Result, token

PARAMS = {"id_especialista": 31, "fecha_inicio": "2030-01-07", "fecha_fin": "2030-01-07",
          "zona_horaria": "America/Cancun"}


class AuthDatabase(Database):
    def __init__(self):
        super().__init__({"tipo": "Paciente"})
        self.specialist_id = 31

    async def execute(self, query, params=None):
        result = await super().execute(query, params)
        if "JOIN public.usuario" in str(query):
            return Result(self.specialist_id)
        return result


class ScheduleResult(Result):
    def all(self):
        return self.row


class ScheduleDatabase(Database):
    async def execute(self, query, params=None):
        await super().execute(query, params)
        return ScheduleResult(self.row)


class HorariosTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = AuthDatabase()
        self.patients = PatientsDatabase([{"id_paciente": 83}])
        self.schedule = ScheduleDatabase([{"id_franja": 51, "duracion_minutos": 60,
                                          "modalidades": ["virtual", "presencial"],
                                          "ubicacion": "Consultorio Norte",
                                          "direccion": "Calle Salud 12",
                                          "inicio_utc": datetime(2030, 1, 7, 15, tzinfo=timezone.utc),
                                          "fin_utc": datetime(2030, 1, 7, 16, tzinfo=timezone.utc)}])
        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_patients_db] = lambda: self.patients
        app.dependency_overrides[get_db] = lambda: self.schedule
        app.dependency_overrides[instante_actual] = lambda: datetime(2029, 1, 1, tzinfo=timezone.utc)
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer " + token(sub="7", role="Paciente")}

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        self.env.stop()

    def get(self, params=PARAMS):
        return self.client.get("/api/agenda/horarios", params=params, headers=self.headers)

    def test_paciente_vinculado_y_conversion_sin_exponer_citas(self):
        r = self.get()
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["horarios"][0]["inicio_local"], "2030-01-07T10:00:00-05:00")
        self.assertEqual(self.schedule.calls[0]["paciente"], 83)
        self.assertEqual(set(r.json()["horarios"][0]),
                         {"id_franja", "duracion_minutos", "modalidades", "ubicacion",
                          "direccion", "inicio_utc", "fin_utc", "inicio_local", "fin_local"})
        self.assertEqual(r.json()["horarios"][0]["modalidades"], ["virtual", "presencial"])
        self.get({**PARAMS, "id_paciente": 93})
        self.assertEqual(self.schedule.calls[-1]["paciente"], 83)

    def test_consulta_aplica_corte_de_dos_horas(self):
        app.dependency_overrides[instante_actual] = lambda: datetime(2030, 1, 7, 13, tzinfo=timezone.utc)
        self.assertEqual(self.get().status_code, 200)
        self.assertEqual(self.schedule.calls[-1]["ahora"], datetime(2030, 1, 7, 15, tzinfo=timezone.utc))

    def test_falta_sesion_vinculo_o_rol_correcto(self):
        self.assertEqual(self.client.get("/api/agenda/horarios", params=PARAMS).status_code, 401)
        self.patients.row = []
        self.assertEqual(self.get().status_code, 409)
        self.patients.row = [{"id_paciente": 83}, {"id_paciente": 84}]
        self.assertEqual(self.get().status_code, 409)
        self.auth.row = {"tipo": "Nutrióloga"}
        self.assertEqual(self.get().status_code, 403)
        self.assertEqual(self.schedule.calls, [])

    def test_especialista_inexistente_o_inactiva(self):
        self.auth.specialist_id = None
        self.assertEqual(self.get().status_code, 404)
        self.assertEqual(self.schedule.calls, [])

    def test_consulta_invalida(self):
        for params in ({**PARAMS, "zona_horaria": "Zona/Falsa"}, {**PARAMS, "id_especialista": 0},
                       {**PARAMS, "fecha_inicio": "2030-01-08"}, {**PARAMS, "fecha_fin": "2030-02-07"},
                       {**PARAMS, "fecha_inicio": "9999-12-31", "fecha_fin": "9999-12-31"}):
            with self.subTest(params=params):
                self.assertEqual(self.get(params).status_code, 422)
        self.assertEqual(self.schedule.calls, [])

    def test_sin_horarios_y_limite_de_respuesta(self):
        self.schedule.row = []
        self.assertEqual(self.get().json()["horarios"], [])
        self.schedule.row = [None] * 5001
        self.assertEqual(self.get().status_code, 422)

    def test_fallos_de_base(self):
        self.auth.fail = True
        self.assertEqual(self.get().status_code, 503)
        self.auth.fail = False
        self.schedule.fail = True
        self.assertEqual(self.get().status_code, 503)

    def test_rango_de_dia_en_zona_con_cambio_horario(self):
        inicio, fin = rango_consulta(date(2026, 3, 8), date(2026, 3, 8), "America/New_York")
        self.assertEqual((fin - inicio).total_seconds(), 23 * 3600)


if __name__ == "__main__":
    unittest.main()
