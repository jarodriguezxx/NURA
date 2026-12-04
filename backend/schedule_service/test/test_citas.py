"""Contrato de reserva y consulta con bases simuladas; sin PostgreSQL real."""
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_auth_db, get_db, get_patients_db
from app.citas import reloj_solicitud
from app.horarios import instante_actual
from app.main import app
from test.test_patient_identity import PatientsDatabase
from test.test_security import KEY, Result, token

FRANJA = {"id_franja": 51, "duracion_minutos": 60, "modalidades": ["presencial", "virtual"],
          "ubicacion": "Consultorio Norte", "direccion": "Calle Salud 12"}
CITA = {"id_cita": 101, "id_paciente": 83, "id_especialista": 31, "id_franja": 51,
        "modalidad": "presencial", "estado": "confirmada", "ubicacion": "Consultorio Norte",
        "direccion": "Calle Salud 12", "fecha_inicio": datetime(2030, 6, 3, 15, tzinfo=timezone.utc),
        "fecha_fin": datetime(2030, 6, 3, 16, tzinfo=timezone.utc), "tiene_enlace": False}
BODY = {"id_especialista": 31, "inicio_utc": "2030-06-03T15:00:00Z",
        "modalidad": "presencial", "zona_horaria": "America/Mexico_City"}


class AuthDatabase:
    def __init__(self):
        self.row = {"tipo": "Paciente"}
        self.specialist_id = 31
        self.fail = False
        self.calls = []
        self.patient_names = [{"id_usuario": 8, "nombre": "Paciente sintética"}]
        self.catalog = [{"id_especialista": i, "nombre": f"Especialista {i}", "especialidad": "Nutrióloga"}
                        for i in (31, 32, 33)]

    async def execute(self, query, params=None):
        self.calls.append(params)
        if self.fail:
            raise SQLAlchemyError("fallo simulado")
        q = str(query)
        if "u.tipo AS especialidad" in q:
            return MappingResult(self.catalog)
        if "SELECT id_usuario, nombre FROM public.usuario" in q:
            return MappingResult(self.patient_names)
        if "LEFT JOIN public.especialistas" in q:
            return Result(self.row)
        if "FROM public.especialistas e JOIN" in q:
            return Result(self.specialist_id)
        return Result(self.row)


class MappingResult(Result):
    def mappings(self):
        return self

    def one_or_none(self):
        return self.row

    def all(self):
        return self.row if isinstance(self.row, list) else []


class ScheduleDatabase:
    def __init__(self):
        self.franja = dict(FRANJA)
        self.insertada = dict(CITA)
        self.detalle = dict(CITA)
        self.conferencia = {"modalidad": "virtual", "estado": "confirmada",
                            "fecha_fin": datetime(2030, 6, 3, 16, tzinfo=timezone.utc),
                            "enlace_virtual": "https://meet.google.com/abc-defg-hij"}
        self.acceso = []
        self.tarifa = 0
        self.fail = False
        self.calls = []
        self.committed = False
        self.rolled_back = False

    async def execute(self, query, params=None):
        q = str(query)
        self.calls.append((q, params))
        if self.fail:
            raise SQLAlchemyError("fallo simulado")
        if q.startswith("SELECT pg_advisory"):
            return MappingResult(None)
        if "FROM public.franja_disponibilidad" in q:
            return MappingResult(self.franja)
        if "FROM public.tarifa_especialista" in q and "ANY(CAST(:ids" in q:
            return MappingResult([])
        if "FROM public.tarifa_especialista" in q:
            return Result(self.tarifa)
        if "INSERT INTO public.cita" in q:
            if self.insertada is None:
                return MappingResult(None)
            row = dict(self.insertada)
            row.update({
                "id_franja": params["franja"], "modalidad": params["modalidad"],
                "estado": "pendiente", "ubicacion": params["ubicacion"],
                "direccion": params["direccion"], "fecha_inicio": params["inicio"],
                "fecha_fin": params["fin"], "solicitud_vence": params["vence"],
                "precio_centavos": params["precio"], "estado_pago": "no_requerido",
            })
            return MappingResult(row)
        if "SELECT modalidad, estado, fecha_fin, enlace_virtual" in q:
            return MappingResult(self.conferencia)
        if "ORDER BY fecha_inicio DESC" in q:
            return MappingResult([CITA])
        if "modalidad = 'virtual'" in q:
            return MappingResult(self.acceso)
        if "WHERE id_cita = :cita" in q:
            return MappingResult(self.detalle)
        raise AssertionError(f"Consulta inesperada: {q}")

    async def commit(self):
        self.committed = True

    async def rollback(self):
        self.rolled_back = True


class CitasTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"JWT_SECRET": KEY})
        self.env.start()
        self.auth = AuthDatabase()
        self.patients = PatientsDatabase([{"id_paciente": 83}])
        self.patients.execute_original = self.patients.execute
        async def patients_execute(query, params=None):
            if "SELECT id_paciente, id_usuario" in str(query):
                self.patients.calls.append(params)
                if self.patients.fail:
                    raise SQLAlchemyError("fallo simulado")
                return MappingResult([{"id_paciente": 83, "id_usuario": 8}])
            return await self.patients.execute_original(query, params)
        self.patients.execute = patients_execute
        self.schedule = ScheduleDatabase()
        app.dependency_overrides[get_auth_db] = lambda: self.auth
        app.dependency_overrides[get_patients_db] = lambda: self.patients
        app.dependency_overrides[get_db] = lambda: self.schedule
        app.dependency_overrides[instante_actual] = lambda: datetime(2029, 1, 1, tzinfo=timezone.utc)
        app.dependency_overrides[reloj_solicitud] = lambda: lambda: datetime(2029, 1, 1, tzinfo=timezone.utc)
        self.client = TestClient(app)
        self.patient = {"Authorization": "Bearer " + token(sub="8", role="Paciente")}
        self.specialist = {"Authorization": "Bearer " + token()}

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        self.env.stop()

    def post(self, body=BODY, headers=None):
        return self.client.post("/api/agenda/citas", json=body, headers=headers or self.patient)

    def test_solicitud_sin_modalidad_queda_por_definir(self):
        body={k:v for k,v in BODY.items() if k!='modalidad'}
        r=self.post(body)
        self.assertEqual(r.status_code,201,r.text)
        self.assertEqual(r.json()['modalidad'],'por_definir')
        self.assertEqual(r.json()['estado'],'pendiente')
        self.assertIsNone(r.json()['ubicacion'])
        self.assertFalse(r.json()['conferencia_lista'])

    def test_solicitud_presencial_toma_datos_del_consultorio(self):
        r = self.post()
        self.assertEqual(r.status_code, 201, r.text)
        data = r.json()
        self.assertEqual((data["estado"], data["modalidad"]), ("pendiente", "presencial"))
        self.assertEqual(data["ubicacion"], "Consultorio Norte")
        self.assertEqual(data["direccion"], "Calle Salud 12")
        self.assertEqual(data["inicio_local"], "2030-06-03T09:00:00-06:00")
        self.assertFalse(data["conferencia_lista"])
        self.assertNotIn("enlace", data)
        insert = next(p for q, p in self.schedule.calls if "INSERT INTO public.cita" in q)
        self.assertEqual(insert["paciente"], 83)
        self.assertEqual(insert["especialista"], 31)
        self.assertEqual(insert["precio"], 0)
        self.assertEqual(insert["vence"], datetime(2029, 1, 1, 2, tzinfo=timezone.utc))
        self.assertTrue(self.schedule.committed)

    def test_reserva_virtual_retiene_horario_sin_enlace(self):
        r = self.post({**BODY, "modalidad": "virtual"})
        self.assertEqual(r.status_code, 201, r.text)
        data = r.json()
        self.assertEqual(data["estado"], "pendiente")
        self.assertIsNone(data["ubicacion"])
        self.assertFalse(data["conferencia_lista"])
        insert = next(p for q, p in self.schedule.calls if "INSERT INTO public.cita" in q)
        self.assertNotIn("operacion", insert)
        self.assertEqual(insert["vence"].hour, 2)

    def test_rechaza_horario_modalidad_o_pasado_invalido(self):
        response = self.post({**BODY, "inicio_utc": "2028-06-03T15:00:00Z"})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.schedule.calls, [])
        self.schedule.franja = None
        self.assertEqual(self.post().status_code, 409)
        self.schedule.franja = dict(FRANJA, modalidades=["presencial"])
        self.assertEqual(self.post({**BODY, "modalidad": "virtual"}).status_code, 201)
        self.schedule.franja = dict(FRANJA, ubicacion=None, direccion=None,
                                    modalidades=["presencial"])
        self.assertEqual(self.post().status_code, 409)

    def test_anticipacion_de_dos_horas_inclusiva(self):
        app.dependency_overrides[reloj_solicitud] = lambda: lambda: datetime(2030, 6, 3, 13, tzinfo=timezone.utc)
        self.assertEqual(self.post().status_code, 201)
        app.dependency_overrides[reloj_solicitud] = lambda: lambda: datetime(2030, 6, 3, 13, 0, 0, 1, tzinfo=timezone.utc)
        self.schedule.calls.clear()
        self.assertEqual(self.post().status_code, 409)
        self.assertEqual(self.schedule.calls, [])

    def test_conflicto_de_carrera_no_confirma(self):
        self.schedule.insertada = None
        r = self.post()
        self.assertEqual(r.status_code, 409)
        self.assertTrue(self.schedule.rolled_back)
        self.assertFalse(self.schedule.committed)

    def test_identidad_vinculo_y_especialista(self):
        self.assertEqual(self.client.post("/api/agenda/citas", json=BODY).status_code, 401)
        self.patients.row = []
        self.assertEqual(self.post().status_code, 409)
        self.patients.row = [{"id_paciente": 83}, {"id_paciente": 84}]
        self.assertEqual(self.post().status_code, 409)
        self.patients.row = [{"id_paciente": 83}]
        self.assertEqual(self.post(headers=self.specialist).status_code, 403)
        self.auth.specialist_id = None
        self.assertEqual(self.post().status_code, 404)
        self.auth.fail = True
        self.assertEqual(self.post().status_code, 503)
        self.assertFalse(self.schedule.committed)

    def test_entrada_invalida_no_consulta_franjas(self):
        naive = {**BODY, "inicio_utc": "2030-06-03T15:00:00"}
        for body in (naive, {**BODY, "modalidad": "mixta"},
                     {**BODY, "zona_horaria": "Zona/Falsa"},
                     {**BODY, "id_paciente": 99}, {**BODY, "id_especialista": 0}):
            with self.subTest(body=body):
                self.assertEqual(self.post(body).status_code, 422)
        self.assertEqual(self.schedule.calls, [])

    def test_fallo_de_base_no_declara_exito(self):
        self.schedule.fail = True
        self.assertEqual(self.post().status_code, 503)
        self.assertTrue(self.schedule.rolled_back)

    def test_lista_y_detalle_propios(self):
        r = self.client.get("/api/agenda/citas", params={"zona_horaria": "America/Mexico_City"},
                            headers=self.patient)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(len(r.json()["citas"]), 1)
        self.assertNotIn("nombre_paciente", r.json()["citas"][0])
        query = next(q for q, _ in self.schedule.calls if "ORDER BY fecha_inicio DESC" in q)
        self.assertIn("id_paciente = :id", query)
        self.assertNotIn("estado <> 'cancelada'", query, "el paciente conserva su historial")
        r = self.client.get("/api/agenda/citas/101", params={"zona_horaria": "America/Mexico_City"},
                            headers=self.patient)
        self.assertEqual(r.status_code, 200, r.text)
        self.schedule.detalle = None
        self.assertEqual(self.client.get(
            "/api/agenda/citas/101", params={"zona_horaria": "UTC"}, headers=self.patient).status_code, 404)

    def test_especialista_consulta_solo_sus_citas(self):
        self.auth.row = {"tipo": "Nutrióloga", "id_especialista": 31, "estado": True}
        headers = {"Authorization": "Bearer " + token()}
        r = self.client.get("/api/agenda/citas", params={"zona_horaria": "UTC"}, headers=headers)
        self.assertEqual(r.status_code, 200, r.text)
        query = next(q for q, _ in self.schedule.calls if "ORDER BY fecha_inicio DESC" in q)
        self.assertIn("id_especialista = :id", query)
        self.assertIn("estado <> 'cancelada'", query)
        self.assertEqual(r.json()["citas"][0]["id_usuario_paciente"], 8)
        self.assertIn("solicitud_vence <= statement_timestamp()", query)
        self.assertIn("pago_vence <= statement_timestamp()", query)
        self.assertEqual(r.json()["citas"][0]["nombre_paciente"], "Paciente sintética")
        self.assertEqual(self.client.get(
            "/api/agenda/citas/101", params={"zona_horaria": "UTC"}, headers=headers
        ).json()["nombre_paciente"], "Paciente sintética")
        self.assertEqual(next(p for p in self.patients.calls if p and "ids" in p), {"ids": [83]})
        self.assertEqual(next(p for p in self.auth.calls if p and "ids" in p), {"ids": [8]})
        self.schedule.detalle = None
        self.assertEqual(self.client.get(
            "/api/agenda/citas/101", params={"zona_horaria": "UTC"}, headers=headers
        ).status_code, 404)

    def test_catalogo_solo_para_paciente_vinculado_sin_limite_de_dos(self):
        r = self.client.get("/api/agenda/especialistas", headers=self.patient)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(len(r.json()["especialistas"]), 3)
        self.assertEqual(self.client.get("/api/agenda/especialistas").status_code, 401)
        self.patients.row = []
        self.assertEqual(self.client.get("/api/agenda/especialistas", headers=self.patient).status_code, 409)
        self.assertEqual(self.client.get("/api/agenda/especialistas", headers=self.specialist).status_code, 403)

    def test_cors_solo_origen_local(self):
        for origin, expected in (("http://localhost:5173", "http://localhost:5173"),
                                 ("https://externo.invalid", None)):
            r = self.client.options("/api/agenda/franjas", headers={
                "Origin": origin, "Access-Control-Request-Method": "PUT",
                "Access-Control-Request-Headers": "authorization,content-type",
            })
            self.assertEqual(r.headers.get("access-control-allow-origin"), expected)

    def test_conferencia_profesional_filtra_por_especialista_asignada(self):
        self.auth.row = {"tipo": "Nutrióloga", "id_especialista": 31, "estado": True}
        url = "/api/agenda/citas/101/conferencia"
        response = self.client.get(url, headers=self.specialist)
        self.assertEqual(response.status_code, 200, response.text)
        query, params = self.schedule.calls[-1]
        self.assertIn("id_especialista = :usuario", query)
        self.assertEqual(params, {"cita": 101, "usuario": 31})
        self.schedule.conferencia = None
        self.assertEqual(self.client.get(url, headers=self.specialist).status_code, 404)

    def test_acceso_virtual_y_conferencia(self):
        r = self.client.get("/api/agenda/acceso-virtual",
                            params={"zona_horaria": "America/Mexico_City"}, headers=self.patient)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["citas"], [])
        query = next(q for q, _ in self.schedule.calls if "modalidad = 'virtual'" in q)
        self.assertIn("estado = 'confirmada'", query)
        self.assertIn("fecha_fin > :ahora", query)

        r = self.client.get("/api/agenda/citas/101/conferencia", headers=self.patient)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["enlace"], "https://meet.google.com/abc-defg-hij")
        for change, status in (({"estado": "preparando"}, 409),
                               ({"fecha_fin": datetime(2028, 1, 1, tzinfo=timezone.utc)}, 409),
                               (None, 404)):
            self.schedule.conferencia = None if change is None else {
                "modalidad": "virtual", "estado": "confirmada",
                "fecha_fin": datetime(2030, 6, 3, 16, tzinfo=timezone.utc),
                "enlace_virtual": "https://meet.google.com/abc-defg-hij", **change}
            self.assertEqual(self.client.get(
                "/api/agenda/citas/101/conferencia", headers=self.patient).status_code, status)


if __name__ == "__main__":
    unittest.main()
