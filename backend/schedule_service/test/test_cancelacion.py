"""Cancelación de solicitudes y presenciales: estados y errores sin bases reales."""
import unittest
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.citas import reloj_cancelacion
from app.database import get_db
from app.main import app
from app.security import AgendaIdentity, agenda_identity


class Resultado:
    def __init__(self, fila):
        self.fila = fila

    def mappings(self):
        return self

    def one_or_none(self):
        return self.fila

    def all(self):
        return self.fila if isinstance(self.fila, list) else []


class BaseSimulada:
    def __init__(self):
        self.fila = {"id_cita": 101, "id_paciente": 83, "id_especialista": 31,
                     "modalidad": "presencial", "estado": "confirmada",
                     "fecha_inicio": datetime(2030, 1, 1, 15, tzinfo=timezone.utc),
                     "fecha_fin": datetime(2030, 1, 1, 16, tzinfo=timezone.utc),
                     "solicitud_vence": None, "operacion_meet": None,
                     "evento_meet": None, "enlace_virtual": None}
        self.calls = []
        self.fail = False
        self.fail_commit = False
        self.fail_queue = False
        self.rolled_back = False
        self.committed = False

    async def execute(self, query, params):
        self.calls.append((str(query), params))
        if self.fail:
            raise SQLAlchemyError("fallo sintético")
        if self.fail_queue and "INSERT INTO public.retiro_evento_meet" in str(query):
            raise SQLAlchemyError("fallo sintético de cola")
        if "FROM public.reagenda_cita" in str(query):
            return Resultado(None)
        if "FROM public.cita WHERE id_cita IN" in str(query):
            return Resultado([self.fila] if self.fila else [])
        return Resultado(self.fila)

    async def commit(self):
        if self.fail_commit:
            raise SQLAlchemyError("fallo sintético")
        self.committed = True

    async def rollback(self):
        self.rolled_back = True


class CancelacionTests(unittest.TestCase):
    def setUp(self):
        self.db = BaseSimulada()
        self.ahora = datetime(2030, 1, 1, 13, tzinfo=timezone.utc)
        self.identity = AgendaIdentity(role="paciente", user_id=8, patient_id=83)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[agenda_identity] = lambda: self.identity
        app.dependency_overrides[reloj_cancelacion] = lambda: lambda: self.ahora
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()

    def cancelar(self):
        return self.client.post("/api/agenda/citas/101/cancelar")

    def test_limite_inclusivo_y_filtro_paciente(self):
        r = self.cancelar()
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json(), {"id_cita": 101, "estado": "cancelada"})
        self.assertIn("id_paciente = :id", self.db.calls[0][0])
        self.assertTrue(any("FOR UPDATE" in q for q, _ in self.db.calls))
        self.assertEqual(self.db.calls[0][1]["id"], 83)
        self.assertTrue(self.db.committed)

    def test_especialista_no_puede_cancelar(self):
        self.identity = AgendaIdentity(role="especialista", user_id=7, specialist_id=31)
        response = self.cancelar()
        self.assertEqual(response.status_code, 403)
        self.assertIn("reagenda", response.json()["detail"])
        self.assertEqual(self.db.calls, [])
        self.assertFalse(self.db.committed)

    def test_fuera_de_plazo_y_estados_no_admitidos(self):
        self.ahora += timedelta(microseconds=1)
        self.assertEqual(self.cancelar().status_code, 409)
        self.ahora -= timedelta(microseconds=1)
        for estado in ("pendiente", "cancelada", "completada", "preparando"):
            self.db.fila["estado"] = estado
            self.assertEqual(self.cancelar().status_code, 409)
        self.db.fila.update(modalidad="virtual", estado="confirmada")
        self.assertEqual(self.cancelar().status_code, 409)
        self.assertFalse(any("UPDATE public.cita" in sql for sql, _ in self.db.calls))

    def test_pendientes_vigentes_de_ambas_modalidades(self):
        for modalidad in ("presencial", "virtual"):
            with self.subTest(modalidad=modalidad):
                self.db.calls.clear()
                self.db.fila.update(estado="pendiente", modalidad=modalidad,
                                    solicitud_vence=self.ahora + timedelta(hours=1))
                self.assertEqual(self.cancelar().status_code, 200)
                self.assertIn("solicitud_vence = NULL", self.db.calls[-1][0])

    def test_pendiente_vencida_o_con_datos_meet_no_se_cancela(self):
        self.db.fila.update(estado="pendiente", modalidad="virtual",
                            solicitud_vence=self.ahora)
        self.assertEqual(self.cancelar().status_code, 409)
        self.db.fila["solicitud_vence"] = self.ahora + timedelta(hours=1)
        for campo in ("operacion_meet", "evento_meet", "enlace_virtual"):
            with self.subTest(campo=campo):
                self.db.fila[campo] = "valor"
                self.assertEqual(self.cancelar().status_code, 409)
                self.db.fila[campo] = None
        self.assertFalse(any("UPDATE public.cita" in sql for sql, _ in self.db.calls))

    def test_virtual_con_operacion_cancela_y_encola_retiro(self):
        operacion = UUID("11111111-2222-4333-8444-555555555555")
        for estado in ("preparando", "confirmada"):
            with self.subTest(estado=estado):
                self.db.calls.clear()
                self.db.fila.update(estado=estado, modalidad="virtual", operacion_meet=operacion,
                                    evento_meet="nura" + operacion.hex)
                r = self.cancelar()
                self.assertEqual(r.status_code, 200, r.text)
                self.assertEqual(r.json()["retiro_evento"], "pendiente")
                insercion = next(p for q, p in self.db.calls if "INSERT INTO public.retiro_evento_meet" in q)
                self.assertEqual(insercion["operacion"], operacion)

    def test_virtual_sin_identidad_o_con_evento_ajeno_requiere_revision(self):
        self.db.fila.update(estado="confirmada", modalidad="virtual", operacion_meet=None)
        self.assertEqual(self.cancelar().status_code, 409)
        self.db.fila.update(operacion_meet=UUID("11111111-2222-4333-8444-555555555555"),
                            evento_meet="ajeno")
        self.assertEqual(self.cancelar().status_code, 409)
        self.assertFalse(any("INSERT INTO public.retiro_evento_meet" in q for q, _ in self.db.calls))

    def test_error_de_cola_no_cancela_ni_confirma(self):
        self.db.fila.update(estado="preparando", modalidad="virtual",
                            operacion_meet=UUID("11111111-2222-4333-8444-555555555555"))
        self.db.fail_queue = True
        self.assertEqual(self.cancelar().status_code, 503)
        self.assertTrue(self.db.rolled_back)
        self.assertFalse(self.db.committed)
        self.assertFalse(any("UPDATE public.cita" in q for q, _ in self.db.calls))

    def test_inexistente_y_fallos_no_reportan_exito(self):
        self.db.fila = None
        self.assertEqual(self.cancelar().status_code, 404)
        self.db.fail = True
        self.assertEqual(self.cancelar().status_code, 503)
        self.db.fail = False
        self.db.fila = {"id_cita": 101, "id_paciente": 83, "id_especialista": 31,
                        "modalidad": "presencial", "estado": "confirmada",
                        "fecha_inicio": datetime(2030, 1, 1, 15, tzinfo=timezone.utc),
                        "solicitud_vence": None, "operacion_meet": None,
                        "evento_meet": None, "enlace_virtual": None}
        self.db.fail_commit = True
        self.assertEqual(self.cancelar().status_code, 503)
        self.assertTrue(self.db.rolled_back)
        self.assertFalse(self.db.committed)


if __name__ == "__main__":
    unittest.main()
