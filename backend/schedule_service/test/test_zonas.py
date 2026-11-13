"""Validación de zonas IANA y cambios de horario, sin bases de datos."""
import unittest
from datetime import datetime, timezone

from app.zonas import (FranjaCambioHorario, HoraLocalAmbigua, HoraLocalInexistente,
                       ZonaHorariaInvalida, franja_local_a_utc, hora_local_a_utc)


class ZonaTests(unittest.TestCase):
    def test_distintas_zonas_y_dia_utc(self):
        local = datetime(2026, 1, 15, 23, 0)
        self.assertEqual(hora_local_a_utc(local, "America/Mexico_City"),
                         datetime(2026, 1, 16, 5, 0, tzinfo=timezone.utc))
        self.assertEqual(hora_local_a_utc(local, "America/Cancun"),
                         datetime(2026, 1, 16, 4, 0, tzinfo=timezone.utc))

    def test_hora_inexistente(self):
        with self.assertRaises(HoraLocalInexistente):
            hora_local_a_utc(datetime(2026, 3, 8, 2, 30), "America/New_York")

    def test_hora_ambigua(self):
        with self.assertRaises(HoraLocalAmbigua):
            hora_local_a_utc(datetime(2026, 11, 1, 1, 30), "America/New_York")

    def test_hora_inequivoca_en_dia_de_cambio(self):
        self.assertEqual(hora_local_a_utc(datetime(2026, 11, 1, 3, 0), "America/New_York"),
                         datetime(2026, 11, 1, 8, 0, tzinfo=timezone.utc))

    def test_zona_faltante_o_invalida(self):
        for zone in ("", None, "Zona/Inexistente", "../Europe/Madrid"):
            with self.subTest(zone=zone), self.assertRaises(ZonaHorariaInvalida):
                hora_local_a_utc(datetime(2026, 1, 1, 9), zone)

    def test_no_acepta_hora_con_zona_incorporada(self):
        with self.assertRaises(ValueError):
            hora_local_a_utc(datetime(2026, 1, 1, 9, tzinfo=timezone.utc), "America/Mexico_City")

    def test_franja_valida_conserva_instantes_utc(self):
        self.assertEqual(franja_local_a_utc(datetime(2026, 1, 15, 9), datetime(2026, 1, 15, 13),
                                           "America/Mexico_City"),
                         (datetime(2026, 1, 15, 15, tzinfo=timezone.utc),
                          datetime(2026, 1, 15, 19, tzinfo=timezone.utc)))

    def test_franja_cruza_dia_utc_pero_no_local(self):
        self.assertEqual(franja_local_a_utc(datetime(2026, 1, 15, 17), datetime(2026, 1, 15, 20),
                                           "America/Mexico_City"),
                         (datetime(2026, 1, 15, 23, tzinfo=timezone.utc),
                          datetime(2026, 1, 16, 2, tzinfo=timezone.utc)))

    def test_franja_que_atraviesa_transicion(self):
        for date in ((2026, 3, 8), (2026, 11, 1)):
            with self.subTest(date=date), self.assertRaises(FranjaCambioHorario):
                franja_local_a_utc(datetime(*date, 0), datetime(*date, 4), "America/New_York")

    def test_transicion_media_hora(self):
        with self.assertRaises(FranjaCambioHorario):
            franja_local_a_utc(datetime(2026, 10, 4, 0), datetime(2026, 10, 4, 4), "Australia/Lord_Howe")

    def test_franja_en_dia_de_transicion_fuera_del_cambio(self):
        self.assertEqual(franja_local_a_utc(datetime(2026, 3, 8, 9), datetime(2026, 3, 8, 11),
                                           "America/New_York"),
                         (datetime(2026, 3, 8, 13, tzinfo=timezone.utc),
                          datetime(2026, 3, 8, 15, tzinfo=timezone.utc)))

    def test_franja_invalida_o_con_extremo_ambiguo(self):
        for end in (datetime(2026, 1, 15, 9), datetime(2026, 1, 15, 8), datetime(2026, 1, 16, 10)):
            with self.subTest(end=end), self.assertRaises(ValueError):
                franja_local_a_utc(datetime(2026, 1, 15, 9), end, "America/Mexico_City")
        with self.assertRaises(HoraLocalAmbigua):
            franja_local_a_utc(datetime(2026, 11, 1, 1, 30), datetime(2026, 11, 1, 4), "America/New_York")
        with self.assertRaises(HoraLocalInexistente):
            franja_local_a_utc(datetime(2026, 3, 8, 2, 30), datetime(2026, 3, 8, 4), "America/New_York")


if __name__ == "__main__":
    unittest.main()
