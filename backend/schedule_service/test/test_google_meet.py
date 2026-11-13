"""Calendar/Meet controlado: no usa tokens reales ni modifica calendarios."""
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from uuid import UUID

from app import google_meet as meet
from test.probar_google_meet import main
from test.test_google_calendar_auth import credential

KEY = UUID("11111111-2222-4333-8444-555555555555")
START = datetime(2030, 1, 1, 15, tzinfo=timezone.utc)
END = START + timedelta(minutes=30)


def event(prueba=False, status="success", uri="https://meet.google.com/abc-defg-hij"):
    event_id, marker, inicio, fin = meet.datos_evento(KEY, START, END, prueba)
    return {"id": event_id, "extendedProperties": {"private": marker},
            "start": {"dateTime": inicio.isoformat()}, "end": {"dateTime": fin.isoformat()},
            "conferenceData": {"createRequest": {"status": {"statusCode": status}},
                               "conferenceSolution": {"key": {"type": "hangoutsMeet"}},
                               "entryPoints": [{"entryPointType": "video", "uri": uri}]}}


def response(status=200, data=None):
    return Mock(status_code=status, json=Mock(return_value=data))


class GoogleMeetTests(unittest.TestCase):
    def setUp(self):
        self.factory = patch.object(meet, "AuthorizedSession")
        self.session = self.factory.start().return_value
        self.client = meet.GoogleMeetClient(credential())

    def tearDown(self):
        self.client.__exit__()
        self.factory.stop()

    def test_crea_sin_invitados_y_con_identificador_estable(self):
        self.session.request.return_value = response(201, event())
        result = self.client.crear(KEY, START, END)
        self.assertEqual(result.estado, "lista")
        args = self.session.request.call_args
        self.assertEqual(args.args, ("POST", meet.EVENTS_URL))
        self.assertEqual(args.kwargs["params"]["conferenceDataVersion"], 1)
        payload = args.kwargs["json"]
        self.assertNotIn("attendees", payload)
        self.assertEqual(payload["visibility"], "private")
        self.assertEqual(payload["conferenceData"]["createRequest"]["requestId"], payload["id"])
        self.assertFalse(args.kwargs["allow_redirects"])

    def test_duplicado_consulta_sin_cambiar_identificador(self):
        self.session.request.side_effect = [response(409), response(200, event())]
        result = self.client.crear(KEY, START, END)
        self.assertEqual(result.estado, "lista")
        self.assertEqual([c.args[0] for c in self.session.request.call_args_list], ["POST", "GET"])

    def test_identificadores_distintos_para_citas_distintas(self):
        a = meet.datos_evento(KEY, START, END, False)[0]
        b = meet.datos_evento(UUID("22222222-2222-4333-8444-555555555555"), START, END, False)[0]
        self.assertNotEqual(a, b)

    def test_no_reutiliza_evento_ajeno_o_con_otras_fechas(self):
        for data in (event(prueba=True), {**event(), "start": {"dateTime": END.isoformat()}}):
            self.session.request.return_value = response(200, data)
            with self.assertRaises(meet.GoogleMeetError):
                self.client.consultar(KEY, START, END)

    def test_pendiente_y_fallida_no_devuelven_enlace(self):
        for status, expected in (("pending", "pendiente"), ("failure", "fallida")):
            self.session.request.return_value = response(200, event(status=status))
            result = self.client.consultar(KEY, START, END)
            self.assertEqual(result.estado, expected)
            self.assertIsNone(result.enlace)

    def test_no_acepta_exito_sin_enlace_google_valido(self):
        for uri in ("https://example.invalid", "http://meet.google.com/abc-defg-hij", "https://meet.google.com.ejemplo.invalid/abc-defg-hij"):
            self.session.request.return_value = response(200, event(uri=uri))
            with self.assertRaises(meet.GoogleMeetError):
                self.client.consultar(KEY, START, END)

    def test_error_de_red_no_filtra_datos_ni_reintenta_con_otro_id(self):
        self.session.request.side_effect = RuntimeError("token-no-exponer")
        with self.assertRaises(meet.GoogleMeetError) as failure:
            self.client.crear(KEY, START, END)
        self.assertNotIn("token-no-exponer", str(failure.exception))
        self.assertEqual(self.session.request.call_count, 1)

    def test_403_y_500_no_fabrican_conferencias(self):
        for status in (403, 429, 500):
            self.session.request.return_value = response(status)
            with self.assertRaises(meet.GoogleMeetError):
                self.client.crear(KEY, START, END)

    def test_borrado_limitado_a_pruebas_marcadas(self):
        self.session.request.return_value = response(200, event())
        with self.assertRaises(meet.GoogleMeetError):
            self.client.eliminar_prueba(KEY, START, END)
        self.assertEqual(self.session.request.call_count, 1)
        self.session.request.reset_mock()
        self.session.request.side_effect = [response(200, event(prueba=True)), response(204)]
        self.client.eliminar_prueba(KEY, START, END)
        self.assertEqual([c.args[0] for c in self.session.request.call_args_list], ["GET", "DELETE"])

    def test_retirar_cita_verifica_identidad_marca_y_fechas(self):
        for data in (event(prueba=True), {**event(), "start": {"dateTime": END.isoformat()}},
                     {**event(), "id": "evento-ajeno"}):
            with self.subTest(data=data):
                self.session.request.reset_mock(side_effect=True)
                self.session.request.return_value = response(200, data)
                with self.assertRaises(meet.GoogleMeetError):
                    self.client.eliminar_cita(KEY, START, END)
                self.assertEqual(self.session.request.call_count, 1)
        self.session.request.reset_mock(side_effect=True)
        self.session.request.side_effect = [response(200, event()), response(204)]
        self.assertEqual(self.client.eliminar_cita(KEY, START, END), "retirado")
        self.assertEqual([c.args[0] for c in self.session.request.call_args_list], ["GET", "DELETE"])
        self.assertEqual(self.session.request.call_args.kwargs["params"], {"sendUpdates": "none"})

    def test_retirar_cita_es_idempotente_y_no_oculta_errores(self):
        event_id = meet.datos_evento(KEY, START, END, False)[0]
        for status, data in ((404, None), (410, None), (200, {"id": event_id, "status": "cancelled"})):
            with self.subTest(status=status):
                self.session.request.reset_mock(side_effect=True)
                self.session.request.return_value = response(status, data)
                self.assertEqual(self.client.eliminar_cita(KEY, START, END), "ausente")
                self.assertEqual(self.session.request.call_count, 1)
        for resultado in ([response(403)], [response(500)],
                          [response(200, {"id": "ajeno", "status": "cancelled"})],
                          [response(200, event()), response(500)]):
            with self.subTest(resultado=resultado):
                self.session.request.reset_mock(side_effect=True)
                self.session.request.side_effect = resultado
                with self.assertRaises(meet.GoogleMeetError):
                    self.client.eliminar_cita(KEY, START, END)

    def test_retirar_cita_acepta_ausencia_al_borrar_y_no_filtra_error_red(self):
        for status in (404, 410):
            self.session.request.reset_mock(side_effect=True)
            self.session.request.side_effect = [response(200, event()), response(status)]
            self.assertEqual(self.client.eliminar_cita(KEY, START, END), "ausente")
        self.session.request.reset_mock(side_effect=True)
        self.session.request.side_effect = RuntimeError("token-no-exponer")
        with self.assertRaises(meet.GoogleMeetError) as failure:
            self.client.eliminar_cita(KEY, START, END)
        self.assertNotIn("token-no-exponer", str(failure.exception))

    def test_fechas_invalidas_no_llegan_a_google(self):
        for start, end in ((START.replace(tzinfo=None), END), (END, START)):
            with self.assertRaises(meet.GoogleMeetError):
                self.client.crear(KEY, start, end)
        self.session.request.assert_not_called()


class GoogleMeetCLITests(unittest.TestCase):
    def test_informe_persistido_antes_de_crear_y_reintento_mismo_uuid(self):
        with TemporaryDirectory(prefix="nura-meet-test-") as directory:
            token, report = Path(directory) / "token.json", Path(directory) / "informe.json"
            keys = []

            def create(key, inicio, fin, prueba):
                saved = json.loads(report.read_text(encoding="utf-8"))
                self.assertEqual(saved["reserva_id"], str(key))
                self.assertTrue(prueba)
                keys.append(key)
                return meet.ResultadoMeet("evento-prueba", "lista", "https://meet.google.com/abc-defg-hij")

            with patch("test.probar_google_meet.GoogleMeetClient.desde_token") as factory, redirect_stdout(StringIO()):
                factory.return_value.__enter__.return_value.crear.side_effect = create
                args = ["--token", str(token), "--informe", str(report), "--crear"]
                self.assertEqual(main(args), 0)
                self.assertEqual(main(args), 0)
            self.assertEqual(keys[0], keys[1])

    def test_no_recrea_prueba_eliminada(self):
        with TemporaryDirectory(prefix="nura-meet-test-") as directory:
            report = Path(directory) / "informe.json"
            report.write_text(json.dumps({"tipo": "prueba_google_meet", "reserva_id": str(KEY),
                                         "inicio": START.isoformat(), "fin": END.isoformat(), "estado": "eliminada"}), encoding="utf-8")
            with patch("test.probar_google_meet.GoogleMeetClient.desde_token") as factory, patch("sys.stderr", new_callable=StringIO):
                self.assertEqual(main(["--token", str(Path(directory) / "token.json"), "--informe", str(report), "--crear"]), 1)
                factory.assert_not_called()


if __name__ == "__main__":
    unittest.main()
