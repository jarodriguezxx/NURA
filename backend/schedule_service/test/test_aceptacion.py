"""Aceptación de solicitudes propias con base y reloj simulados."""
import unittest
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.citas import reloj_aceptacion
from app.database import get_db
from app.main import app
from app.security import Specialist, specialist_identity


class Resultado:
    def __init__(self, fila):
        self.fila = fila

    def mappings(self):
        return self

    def one_or_none(self):
        return self.fila


class BaseSimulada:
    def __init__(self, fila):
        self.fila = fila
        self.calls = []
        self.fallar = False
        self.fallar_commit = False
        self.consultorio = {"ubicacion":"Consultorio prueba","direccion":"Direccion prueba"}
        self.confirmado = False
        self.revertido = False

    async def execute(self, query, params):
        if self.fallar:
            raise SQLAlchemyError("fallo simulado")
        self.calls.append((str(query), params))
        if "SELECT ubicacion,direccion" in str(query):
            return Resultado(self.consultorio)
        return Resultado(self.fila)

    async def commit(self):
        if self.fallar_commit:
            raise SQLAlchemyError("fallo simulado")
        self.confirmado = True

    async def rollback(self):
        self.revertido = True


class AceptacionTests(unittest.TestCase):
    def setUp(self):
        self.ahora = datetime(2030, 1, 1, 13, tzinfo=timezone.utc)
        self.fila = {"estado": "pendiente", "modalidad": "presencial", "precio_centavos": 0,
                     "fecha_inicio": self.ahora + timedelta(hours=3),
                     "solicitud_vence": self.ahora + timedelta(hours=1),
                     "es_contrapropuesta": False, "es_reagenda": False,
                     "operacion_meet": None, "evento_meet": None, "enlace_virtual": None}
        self.db = BaseSimulada(self.fila)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[specialist_identity] = lambda: Specialist(user_id=7, specialist_id=31)
        app.dependency_overrides[reloj_aceptacion] = lambda: lambda: self.ahora
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()

    def aceptar(self):
        return self.client.post("/api/agenda/citas/101/aceptar")

    def test_cambia_solicitud_presencial_a_virtual(self):
        self.fila['modalidad'] = 'presencial'
        response = self.client.post('/api/agenda/citas/101/aceptar', json={'modalidad': 'virtual'})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['estado'], 'preparando')
        change = next(params for query, params in self.db.calls if 'SET modalidad=' in query)
        self.assertEqual(change['modalidad'], 'virtual')
        self.assertIsNone(change['direccion'])

    def test_cambia_solicitud_virtual_a_presencial(self):
        self.fila['modalidad'] = 'virtual'
        response = self.client.post('/api/agenda/citas/101/aceptar', json={'modalidad': 'presencial'})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['estado'], 'confirmada')
        change = next(params for query, params in self.db.calls if 'SET modalidad=' in query)
        self.assertEqual(change['modalidad'], 'presencial')
        self.assertEqual(change['direccion'], 'Direccion prueba')

    def test_solicitud_sin_modalidad_exige_eleccion_profesional(self):
        self.fila['modalidad']='por_definir'
        self.assertEqual(self.aceptar().status_code,422)
        self.assertFalse(any('UPDATE public.cita' in sql for sql,_ in self.db.calls))

    def test_profesional_elige_virtual_y_se_prepara_meet(self):
        self.fila['modalidad']='por_definir'
        r=self.client.post('/api/agenda/citas/101/aceptar',json={'modalidad':'virtual'})
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(r.json()['estado'],'preparando')
        self.assertEqual(self.db.calls[1][1]['modalidad'],'virtual')
        self.assertIsNone(self.db.calls[1][1]['direccion'])
        self.assertTrue(self.db.confirmado)

    def test_profesional_elige_presencial_con_consultorio(self):
        self.fila['modalidad']='por_definir'
        r=self.client.post('/api/agenda/citas/101/aceptar',json={'modalidad':'presencial'})
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(r.json()['estado'],'confirmada')
        change=next(params for sql,params in self.db.calls if 'SET modalidad=' in sql)
        self.assertEqual(change['modalidad'],'presencial')
        self.assertEqual(change['direccion'],'Direccion prueba')

    def test_presencial_sin_consultorio_no_acepta(self):
        self.fila['modalidad']='por_definir'
        self.db.consultorio=None
        r=self.client.post('/api/agenda/citas/101/aceptar',json={'modalidad':'presencial'})
        self.assertEqual(r.status_code,409)
        self.assertFalse(self.db.confirmado)

    def test_presencial_se_confirma_y_filtra_por_identidad(self):
        r = self.aceptar()
        self.assertEqual(r.json(), {"id_cita": 101, "estado": "confirmada"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("FOR UPDATE", self.db.calls[0][0])
        self.assertEqual(self.db.calls[0][1]["especialista"], 31)
        self.assertIsNone(self.db.calls[1][1]["operacion"])
        self.assertTrue(self.db.confirmado)

    def test_virtual_prepara_meet_sin_enlace(self):
        self.fila["modalidad"] = "virtual"
        r = self.aceptar()
        self.assertEqual(r.json()["estado"], "preparando")
        self.assertIsInstance(self.db.calls[1][1]["operacion"], UUID)
        self.assertEqual(self.db.calls[1][1]["preparando"], self.ahora)

    def test_rechaza_vencida_iniciada_antigua_y_estado_invalido(self):
        for cambio in ({"solicitud_vence": self.ahora}, {"fecha_inicio": self.ahora},
                       {"solicitud_vence": None}, {"estado": "confirmada"}, {"es_contrapropuesta": True},
                       {"es_reagenda": True},
                       {"modalidad": "virtual", "evento_meet": "existente"}):
            with self.subTest(cambio=cambio):
                original = dict(self.fila)
                self.fila.update(cambio)
                self.assertEqual(self.aceptar().status_code, 409)
                self.fila.clear()
                self.fila.update(original)
        self.assertFalse(any("UPDATE public.cita" in sql for sql, _ in self.db.calls))

    def test_ausente_y_error_de_commit_no_informan_exito(self):
        self.db.fila = None
        self.assertEqual(self.aceptar().status_code, 404)
        self.db.fila = self.fila
        self.db.fallar_commit = True
        self.assertEqual(self.aceptar().status_code, 503)
        self.assertTrue(self.db.revertido)
        self.assertFalse(self.db.confirmado)


if __name__ == "__main__":
    unittest.main()
