"""Provisión explícita con conexiones simuladas; nunca toca bases reales."""
import unittest

from app.patient_provisioning import PatientProvisioningError, vincular_paciente


class FakeResult:
    def __init__(self, rows):
        self.rows = rows

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return self.rows


class FakeConnection:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def execute(self, query, params=None):
        self.calls.append((str(query), params))
        if not self.responses:
            raise AssertionError(f"Consulta inesperada: {query}")
        return FakeResult(self.responses.pop(0))


def cuenta(nombre="Ana Pérez", correo="ana@example.test", tipo="Paciente"):
    return (tipo, nombre, correo)


class ProvisioningTests(unittest.TestCase):
    def test_sin_aplicar_solo_diagnostica(self):
        auth = FakeConnection([[cuenta()]])
        patients = FakeConnection([[]])
        self.assertEqual(vincular_paciente(auth, patients, 8), "sin_vinculo")
        self.assertEqual(len(patients.calls), 1)
        self.assertNotIn("INSERT", patients.calls[0][0].upper())
        self.assertNotIn("pg_advisory", patients.calls[0][0])

    def test_rol_o_cuenta_inexistente_no_consulta_pacientes(self):
        for respuesta in ([], [cuenta(tipo="Nutrióloga")]):
            with self.subTest(respuesta=respuesta):
                patients = FakeConnection([])
                with self.assertRaises(PatientProvisioningError):
                    vincular_paciente(FakeConnection([respuesta]), patients, 8)
                self.assertEqual(patients.calls, [])

    def test_identificador_invalido_no_consulta_bases(self):
        auth, patients = FakeConnection([]), FakeConnection([])
        for value in (0, -1, True, "8", 3.5, 2147483648):
            with self.subTest(value=value):
                with self.assertRaises(PatientProvisioningError):
                    vincular_paciente(auth, patients, value, aplicar=True)
        self.assertEqual((auth.calls, patients.calls), ([], []))

    def test_duplicados_no_eligen_ni_borran(self):
        auth = FakeConnection([[cuenta()]])
        patients = FakeConnection([[], [(83,), (84,)]])
        with self.assertRaisesRegex(PatientProvisioningError, "duplicados"):
            vincular_paciente(auth, patients, 8, aplicar=True)
        self.assertEqual(len(patients.calls), 2)  # advisory lock + lectura
        self.assertNotIn("INSERT", patients.calls[-1][0].upper())

    def test_datos_de_cuenta_incompletos_no_truncan(self):
        for nombre, correo in (("", "a@test"), ("x" * 121, "a@test"),
                               ("Ana", ""), ("Ana", "x" * 101)):
            with self.subTest(nombre=nombre, correo=correo):
                with self.assertRaisesRegex(PatientProvisioningError, "datos"):
                    vincular_paciente(FakeConnection([[cuenta(nombre, correo)]]),
                                      FakeConnection([[], []]), 8, aplicar=True)

    def test_aplicar_exige_restriccion_de_unicidad(self):
        auth = FakeConnection([[cuenta()]])
        patients = FakeConnection([[], [], [(False,)]])
        with self.assertRaisesRegex(PatientProvisioningError, "unicidad"):
            vincular_paciente(auth, patients, 8, aplicar=True)
        self.assertNotIn("INSERT", patients.calls[-1][0].upper())

    def test_crea_o_reutiliza_el_vinculo_sin_duplicar(self):
        for insertado, esperado in (((91,), "creado"), (None, "vinculado")):
            with self.subTest(esperado=esperado):
                auth = FakeConnection([[cuenta()]])
                patients = FakeConnection([[], [], [(True,)], [insertado]])
                self.assertEqual(vincular_paciente(auth, patients, 8, aplicar=True), esperado)
                insert = patients.calls[-1]
                self.assertIn("ON CONFLICT (id_usuario) DO NOTHING", insert[0])
                self.assertEqual(insert[1], (8, "Ana Pérez", "ana@example.test"))

    def test_vinculo_existente_no_se_modifica(self):
        auth = FakeConnection([[cuenta()]])
        patients = FakeConnection([[], [(83,)]])
        self.assertEqual(vincular_paciente(auth, patients, 8, aplicar=True), "vinculado")
        self.assertEqual(len(patients.calls), 2)

    def test_consulta_de_cuenta_bloquea_y_usa_parametros(self):
        auth = FakeConnection([[cuenta()]])
        vincular_paciente(auth, FakeConnection([[]]), 8)
        query, params = auth.calls[0]
        self.assertIn("FOR SHARE", query)
        self.assertEqual(params, (8,))


if __name__ == "__main__":
    unittest.main()
