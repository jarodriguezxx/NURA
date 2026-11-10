"""Pruebas de generación de candidatos sin base de datos."""
import unittest
from datetime import date, datetime, time, timezone

from app.repeticiones import generar_candidatos
from app.zonas import ZonaHorariaInvalida


class RepeticionesTests(unittest.TestCase):
    def test_dias_y_extremos_inclusivos_sin_duplicar(self):
        results = list(generar_candidatos(date(2026, 1, 5), date(2026, 1, 14), [1, 3, 1],
                                          time(9), time(13), "America/Mexico_City"))
        self.assertEqual([r.fecha for r in results], [date(2026, 1, 5), date(2026, 1, 7),
                                                     date(2026, 1, 12), date(2026, 1, 14)])
        self.assertEqual(results[0].inicio_utc, datetime(2026, 1, 5, 15, tzinfo=timezone.utc))
        self.assertEqual(results[0].fin_utc, datetime(2026, 1, 5, 19, tzinfo=timezone.utc))
        self.assertTrue(all(r.error is None for r in results))

    def test_fecha_inexistente_no_impide_las_demas(self):
        results = list(generar_candidatos(date(2026, 3, 1), date(2026, 3, 15), [7],
                                          time(2, 30), time(3, 30), "America/New_York"))
        self.assertEqual([r.error for r in results], [None, "hora_inexistente", None])
        self.assertIsNone(results[1].inicio_utc)
        self.assertIsNone(results[1].fin_utc)

    def test_fecha_ambigua_y_cambio_horario(self):
        args = (date(2026, 10, 25), date(2026, 11, 8), [7])
        ambiguous = list(generar_candidatos(*args, time(1, 30), time(4), "America/New_York"))
        crossing = list(generar_candidatos(*args, time(0), time(4), "America/New_York"))
        self.assertEqual([r.error for r in ambiguous], [None, "hora_ambigua", None])
        self.assertEqual([r.error for r in crossing], [None, "cambio_horario", None])

    def test_sin_dias_coincidentes(self):
        self.assertEqual(list(generar_candidatos(date(2026, 1, 5), date(2026, 1, 5), [2],
                                                  time(9), time(10), "UTC")), [])

    def test_parametros_invalidos_rechazados_antes_de_iterar(self):
        params = [
            (date(2026, 1, 6), date(2026, 1, 5), [1], time(9), time(10), "UTC"),
            (date(2026, 1, 5), date(2026, 1, 5), [], time(9), time(10), "UTC"),
            (date(2026, 1, 5), date(2026, 1, 5), [True], time(9), time(10), "UTC"),
            (date(2026, 1, 5), date(2026, 1, 5), [8], time(9), time(10), "UTC"),
            (date(2026, 1, 5), date(2026, 1, 5), [1], time(10), time(9), "UTC"),
            (date(2026, 1, 5), date(2026, 1, 5), [1], time(9, tzinfo=timezone.utc), time(10), "UTC"),
        ]
        for values in params:
            with self.subTest(values=values), self.assertRaises(ValueError):
                generar_candidatos(*values)
        with self.assertRaises(ZonaHorariaInvalida):
            generar_candidatos(date(2026, 1, 5), date(2026, 1, 5), [1], time(9), time(10), "Zona/Falsa")

    def test_iterador_perezoso_y_ultimo_dia_representable(self):
        candidates = generar_candidatos(date(9999, 12, 31), date(9999, 12, 31), [5],
                                         time(9), time(10), "UTC")
        self.assertFalse(isinstance(candidates, list))
        self.assertEqual([r.fecha for r in candidates], [date(9999, 12, 31)])


if __name__ == "__main__":
    unittest.main()
