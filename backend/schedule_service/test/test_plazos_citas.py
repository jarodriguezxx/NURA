"""Pruebas aisladas de plazos de cancelación y reagenda."""
import unittest
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from app.plazos_citas import (
    puede_cancelar, puede_solicitar_cita, puede_solicitar_reagenda, vencimiento_solicitud,
)


class PlazosCitasTests(unittest.TestCase):
    def setUp(self):
        self.inicio = datetime(2030, 6, 1, 18, tzinfo=timezone.utc)

    def test_solicitud_nueva_exige_dos_horas(self):
        limite = self.inicio - timedelta(hours=2)
        self.assertTrue(puede_solicitar_cita(self.inicio, limite - timedelta(microseconds=1)))
        self.assertTrue(puede_solicitar_cita(self.inicio, limite))
        self.assertFalse(puede_solicitar_cita(self.inicio, limite + timedelta(microseconds=1)))
        self.assertFalse(puede_solicitar_cita(self.inicio, self.inicio))

    def test_cancelacion_limite_inclusivo(self):
        limite = self.inicio - timedelta(hours=2)
        self.assertTrue(puede_cancelar(self.inicio, limite - timedelta(microseconds=1)))
        self.assertTrue(puede_cancelar(self.inicio, limite))
        self.assertFalse(puede_cancelar(self.inicio, limite + timedelta(microseconds=1)))

    def test_reagenda_limites_inclusivos_por_rol(self):
        for rol, horas in (("paciente", 6), ("especialista", 3)):
            with self.subTest(rol=rol):
                limite = self.inicio - timedelta(hours=horas)
                self.assertTrue(puede_solicitar_reagenda(self.inicio, limite, rol))
                self.assertFalse(puede_solicitar_reagenda(
                    self.inicio, limite + timedelta(microseconds=1), rol))

    def test_zonas_distintas_y_transicion_horaria(self):
        inicio = datetime(2026, 11, 1, 3, 30, tzinfo=ZoneInfo("America/New_York"))
        ahora = datetime(2026, 11, 1, 5, 30, tzinfo=timezone.utc)
        self.assertTrue(puede_solicitar_reagenda(inicio, ahora, "especialista"))
        self.assertFalse(puede_solicitar_reagenda(
            inicio, ahora + timedelta(microseconds=1), "especialista"))

    def test_vencimiento_es_dos_horas_de_tiempo_real(self):
        creada = datetime(2026, 11, 1, 1, 30, tzinfo=ZoneInfo("America/New_York"), fold=0)
        self.assertEqual(vencimiento_solicitud(creada),
                         datetime(2026, 11, 1, 7, 30, tzinfo=timezone.utc))

    def test_rechaza_instantes_sin_zona_y_roles_desconocidos(self):
        with self.assertRaises(ValueError):
            puede_cancelar(self.inicio.replace(tzinfo=None), self.inicio)
        with self.assertRaises(ValueError):
            vencimiento_solicitud(self.inicio.replace(tzinfo=None))
        with self.assertRaises(ValueError):
            puede_solicitar_reagenda(self.inicio, self.inicio, "admin")


if __name__ == "__main__":
    unittest.main()
