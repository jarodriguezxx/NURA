"""Contrato HTTP y fallos de registro por fecha sin bases reales."""
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_auth_db, get_db
from app.main import app
from test.test_security import Database, KEY, token

BODY = {"tipo": "fecha", "fecha": "2030-01-07", "zona_horaria": "America/Mexico_City",
        "franjas": [{"hora_inicio": "09:00", "hora_fin": "13:00", "duracion_minutos": 60}]}


class QueryResult:
    def __init__(self, value):
        self.value = value

    def scalar_one(self):
        return self.value

    def scalar_one_or_none(self):
        return self.value

    def mappings(self):
        return self

    def one_or_none(self):
        return self.value

    def all(self):
        return []


class ScheduleDatabase:
    def __init__(self):
        self.fail = False
        self.fail_commit = False
        self.calls = []
        self.committed = False
        self.rolled_back = False
        self.franja = None
        self.citas_vigentes = False
        self.cambio_pendiente = False
        self.historial_cambio = False

    async def execute(self, query, params=None):
        q = str(query)
        if self.fail:
            raise SQLAlchemyError("fallo sintético")
        self.calls.append((q, params))
        if "FROM public.franja_disponibilidad" in q and "FOR UPDATE" in q:
            return QueryResult(self.franja)
        if "FROM public.cambio_franja" in q:
            return QueryResult(self.cambio_pendiente if "estado IN" in q else self.historial_cambio)
        if "FROM public.cita" in q and "SELECT EXISTS" in q:
            return QueryResult(self.citas_vigentes)
        return QueryResult(51 if "INSERT INTO" in q else False)

    async def commit(self):
        if self.fail_commit:
            raise SQLAlchemyError("fallo al confirmar")
        self.committed = True

    async def rollback(self):
        self.rolled_back = True


class FranjasTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = Database({"tipo": "Nutrióloga", "id_especialista": 31, "estado": True})
        self.db = ScheduleDatabase()
        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer " + token()}

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        self.env.stop()

    def post(self, body):
        return self.client.post("/api/agenda/franjas", headers=self.headers, json=body)

    def test_fecha_persistida_desde_identidad(self):
        r = self.post(BODY)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["guardadas"], 1)
        self.assertEqual(r.json()["resultados"][0]["id_franja"], 51)
        params = next(p for q, p in self.db.calls if "INSERT INTO" in q)
        self.assertEqual(params["id"], 31)
        self.assertEqual(params["inicio"].hour, 15)
        self.assertTrue(self.db.committed)

    def test_repeticion_con_error_temporal_parcial(self):
        r = self.post({"tipo": "repeticion", "fecha_inicio": "2026-03-01", "fecha_fin": "2026-03-15",
                       "dias_semana": [7], "zona_horaria": "America/New_York",
                       "franjas": [{"hora_inicio": "02:30", "hora_fin": "04:00"}]})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((r.json()["guardadas"], r.json()["rechazadas"]), (2, 1))
        self.assertEqual(r.json()["resultados"][1]["error"], "hora_inexistente")
        self.assertIsNotNone(r.json()["grupo_id"])

    def test_entrada_invalida_no_escribe(self):
        rep = {"tipo": "repeticion", "fecha_inicio": "2030-01-01", "fecha_fin": "2032-01-01",
               "dias_semana": [1], "zona_horaria": "UTC", "franjas": BODY["franjas"]}
        for body in ({**BODY, "id_especialista": 32}, {**BODY, "zona_horaria": "Zona/Falsa"}, rep,
                     {**rep, "fecha_fin": "2030-01-01", "dias_semana": []},
                     {**BODY, "franjas": [{"hora_inicio": "09:00Z", "hora_fin": "13:00Z"}]},
                     {**BODY, "franjas": [{"hora_inicio": "09:00", "hora_fin": "09:30"}]}):
            with self.subTest(body=body):
                self.assertEqual(self.post(body).status_code, 422)
        self.assertEqual(self.db.calls, [])

    def test_limite_de_candidatos(self):
        r = self.post({"tipo": "repeticion", "fecha_inicio": "2030-01-01", "fecha_fin": "2030-12-31",
                       "dias_semana": [1, 2, 3, 4, 5, 6, 7], "zona_horaria": "UTC",
                       "franjas": BODY["franjas"] * 3})
        self.assertEqual(r.status_code, 422)
        self.assertEqual(self.db.calls, [])

    def test_fecha_sin_utc_representable_es_rechazada(self):
        r = self.post({**BODY, "fecha": "9999-12-31",
                       "franjas": [{"hora_inicio": "23:00", "hora_fin": "23:59", "duracion_minutos": 30}]})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["resultados"][0]["error"], "fecha_fuera_rango")

    def test_sin_acceso_y_lectura_propia(self):
        self.assertEqual(self.client.post("/api/agenda/franjas", json=BODY).status_code, 401)
        self.auth.row = {"tipo": "Paciente", "id_especialista": None, "estado": None}
        self.assertEqual(self.post(BODY).status_code, 403)
        self.auth.row = {"tipo": "Nutrióloga", "id_especialista": 31, "estado": True}
        r = self.client.get("/api/agenda/franjas?fecha_inicio=2030-01-01&fecha_fin=2030-01-31", headers=self.headers)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.db.calls[-1][1]["id"], 31)
        r = self.client.get("/api/agenda/franjas?fecha_inicio=2030-01-31&fecha_fin=2030-01-01", headers=self.headers)
        self.assertEqual(r.status_code, 422)

    def test_modalidades_se_validan_y_se_guardan(self):
        franja = {**BODY["franjas"][0], "modalidades": ["virtual", "presencial"],
                  "ubicacion": " Consultorio Norte ", "direccion": "Calle Salud 12"}
        r = self.post({**BODY, "franjas": [franja]})
        self.assertEqual(r.status_code, 200, r.text)
        params = next(p for q, p in self.db.calls if "INSERT INTO" in q)
        self.assertEqual(params["modalidades"], ["presencial", "virtual"])
        self.assertEqual(params["ubicacion"], "Consultorio Norte")
        self.assertEqual(params["direccion"], "Calle Salud 12")

    def test_modalidades_invalidas_no_escriben(self):
        base = BODY["franjas"][0]
        invalidas = (
            {**base, "modalidades": ["presencial"]},
            {**base, "modalidades": ["presencial"], "ubicacion": "Consultorio"},
            {**base, "modalidades": ["virtual"], "ubicacion": "Consultorio",
             "direccion": "Calle 1"},
            {**base, "modalidades": ["virtual", "virtual"]},
            {**base, "modalidades": []},
            {**base, "modalidades": ["telefonica"]},
            {**base, "modalidades": None, "direccion": "Calle 1"},
        )
        for franja in invalidas:
            with self.subTest(franja=franja):
                self.assertEqual(self.post({**BODY, "franjas": [franja]}).status_code, 422)
        self.assertEqual(self.db.calls, [])

    def franja_propia(self, **changes):
        return {"id_especialista": 31,
                "inicio_utc": datetime(2030, 1, 7, 15, tzinfo=timezone.utc),
                "fin_utc": datetime(2030, 1, 7, 16, tzinfo=timezone.utc), **changes}

    def put(self, body, id_franja=51):
        return self.client.put(f"/api/agenda/franjas/{id_franja}",
                               headers=self.headers, json=body)

    def test_configurar_modalidades_propias(self):
        self.db.franja = self.franja_propia()
        body = {"modalidades": ["presencial"], "ubicacion": "Consultorio Norte",
                "direccion": "Calle Salud 12"}
        r = self.put(body)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["id_franja"], 51)
        self.assertTrue(self.db.committed)
        update = next(p for q, p in self.db.calls if "UPDATE public.franja_disponibilidad" in q)
        self.assertEqual(update["modalidades"], ["presencial"])
        self.assertEqual(update["direccion"], "Calle Salud 12")

    def test_configurar_rechaza_ajena_inexistente_y_con_citas(self):
        body = {"modalidades": ["virtual"]}
        self.db.franja = None
        self.assertEqual(self.put(body).status_code, 404)
        self.db.franja = self.franja_propia(id_especialista=99)
        self.assertEqual(self.put(body).status_code, 403)
        self.db.franja = self.franja_propia()
        self.db.citas_vigentes = True
        self.assertEqual(self.put(body).status_code, 409)
        self.assertFalse(self.db.committed)
        self.assertTrue(self.db.rolled_back)
        self.assertFalse(any("UPDATE public.franja_disponibilidad" in q for q, _ in self.db.calls))

    def delete(self, id_franja=51):
        return self.client.delete(f"/api/agenda/franjas/{id_franja}", headers=self.headers)

    def test_eliminar_franja_libre_propia(self):
        self.db.franja = self.franja_propia()
        response = self.delete()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"id_franja": 51, "eliminada": True})
        self.assertTrue(self.db.committed)
        lock_query = next(q for q, _ in self.db.calls if "pg_advisory_xact_lock(73643" in q)
        self.assertIsNotNone(lock_query)
        self.assertTrue(any("DELETE FROM public.franja_disponibilidad" in q for q, _ in self.db.calls))

    def test_eliminar_rechaza_ajena_inexistente_ocupada_cambio_e_historial(self):
        self.assertEqual(self.client.delete("/api/agenda/franjas/51").status_code, 401)
        self.db.franja = None
        self.assertEqual(self.delete().status_code, 404)
        self.db.franja = self.franja_propia(id_especialista=99)
        self.assertEqual(self.delete().status_code, 403)
        self.db.franja = self.franja_propia()
        self.db.citas_vigentes = True
        self.assertEqual(self.delete().status_code, 409)
        self.db.citas_vigentes = False
        self.db.cambio_pendiente = True
        self.assertEqual(self.delete().status_code, 409)
        self.db.cambio_pendiente = False
        self.db.historial_cambio = True
        self.assertEqual(self.delete().status_code, 409)
        self.assertFalse(self.db.committed)
        self.assertTrue(self.db.rolled_back)
        self.assertFalse(any("DELETE FROM public.franja_disponibilidad" in q for q, _ in self.db.calls))

    def test_configurar_validacion_no_consulta(self):
        for body in ({"modalidades": []}, {"modalidades": ["presencial"]},
                     {"modalidades": ["virtual"], "ubicacion": "X"},
                     {"modalidades": ["mixta"]}, {"modalidades": ["virtual"], "otro": 1}):
            with self.subTest(body=body):
                self.assertEqual(self.put(body).status_code, 422)
        self.assertEqual(self.db.calls, [])

    def test_configurar_fallo_de_base_no_confirma(self):
        self.db.franja = self.franja_propia()
        self.db.fail = True
        self.assertEqual(self.put({"modalidades": ["virtual"]}).status_code, 503)
        self.assertTrue(self.db.rolled_back)
        self.assertFalse(self.db.committed)

    def test_fallo_de_base_o_commit_no_confirma_exitos(self):
        for mode in ("fail", "fail_commit"):
            with self.subTest(mode=mode):
                setattr(self.db, mode, True)
                self.assertEqual(self.post(BODY).status_code, 503)
                self.assertTrue(self.db.rolled_back)
                self.assertFalse(self.db.committed)
                setattr(self.db, mode, False)


if __name__ == "__main__":
    unittest.main()
