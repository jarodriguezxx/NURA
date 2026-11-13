"""Configuración de Google con respuestas controladas; no abre navegador ni usa cuentas reales."""
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from app import google_calendar_auth as auth
from autorizar_google import main


def credential():
    return SimpleNamespace(refresh_token="refresh-sintetico", granted_scopes=list(auth.SCOPES),
                           has_scopes=Mock(return_value=True), to_json=lambda: '{"token":"sintetico"}')


def config():
    return {"installed": {"client_id": "prueba.apps.googleusercontent.com", "client_secret": "sintetico",
                          "auth_uri": "https://accounts.google.com/o/oauth2/auth", "token_uri": auth.TOKEN_URI}}


class GoogleAuthTests(unittest.TestCase):
    def setUp(self):
        self.directory = TemporaryDirectory(prefix="nura-oauth-test-")
        self.root = Path(self.directory.name)

    def tearDown(self):
        self.directory.cleanup()

    def test_rutas_del_repositorio_prohibidas(self):
        with self.assertRaises(auth.GoogleSetupError):
            auth.ruta_privada(auth.REPO_ROOT / "backend/.env")

    def test_cliente_escritorio_y_callback_local(self):
        path = self.root / "cliente.json"
        path.write_text(json.dumps(config()), encoding="utf-8")
        cred = credential()
        with patch.object(auth.InstalledAppFlow, "from_client_config") as factory:
            factory.return_value.run_local_server.return_value = cred
            self.assertIs(auth.autorizar_cuenta(path), cred)
            args = factory.return_value.run_local_server.call_args.kwargs
            self.assertEqual((args["host"], args["port"]), ("127.0.0.1", 0))
            self.assertEqual(args["access_type"], "offline")
            self.assertNotIn("{url}", args["authorization_prompt_message"])

    def test_cliente_web_y_endpoints_arbitrarios_rechazados(self):
        for data in ({"web": config()["installed"]},
                     {"installed": {**config()["installed"], "token_uri": "https://example.invalid/token"}}):
            path = self.root / "cliente.json"
            path.write_text(json.dumps(data), encoding="utf-8")
            with patch.object(auth.InstalledAppFlow, "from_client_config") as factory:
                with self.assertRaises(auth.GoogleSetupError):
                    auth.autorizar_cuenta(path)
                factory.assert_not_called()

    def test_oauth_fallido_no_expone_respuesta(self):
        path = self.root / "cliente.json"
        path.write_text(json.dumps(config()), encoding="utf-8")
        with patch.object(auth.InstalledAppFlow, "from_client_config", side_effect=RuntimeError("codigo-no-exponer")):
            with self.assertRaises(auth.GoogleSetupError) as failure:
                auth.autorizar_cuenta(path)
            self.assertNotIn("codigo-no-exponer", str(failure.exception))

    def test_permisos_y_refresh_obligatorios(self):
        for field, value in (("refresh_token", None), ("granted_scopes", [])):
            cred = credential()
            setattr(cred, field, value)
            with self.assertRaises(auth.GoogleSetupError):
                auth.comprobar_credencial(cred)

    def test_verifica_solo_metadatos_sin_crear_eventos(self):
        with patch.object(auth, "AuthorizedSession") as factory:
            session = factory.return_value.__enter__.return_value
            session.get.return_value.status_code = 200
            session.get.return_value.json.return_value = {"conferenceProperties": {"allowedConferenceSolutionTypes": ["hangoutsMeet"]}}
            auth.verificar_calendario(credential())
            session.get.assert_called_once_with("https://www.googleapis.com/calendar/v3/calendars/primary", timeout=20)
            session.post.assert_not_called()

    def test_fallos_de_calendar_y_cuenta_sin_meet(self):
        with patch.object(auth, "AuthorizedSession") as factory:
            response = factory.return_value.__enter__.return_value.get.return_value
            response.status_code = 403
            with self.assertRaises(auth.GoogleSetupError):
                auth.verificar_calendario(credential())
            response.status_code = 200
            response.json.return_value = {"conferenceProperties": None}
            with self.assertRaises(auth.GoogleSetupError):
                auth.verificar_calendario(credential())

    def test_guardado_privado_y_no_sobrescribe(self):
        output = self.root / "token.json"
        auth.guardar_token(output, credential())
        self.assertEqual(json.loads(output.read_text())["token"], "sintetico")
        with self.assertRaises(auth.GoogleSetupError):
            auth.guardar_token(output, credential())
        self.assertEqual(len(list(self.root.iterdir())), 1)

    def test_fallo_de_permisos_no_guarda_tokens(self):
        output = self.root / "token.json"
        with patch.object(auth, "proteger_archivo", side_effect=OSError("fallo")):
            with self.assertRaises(auth.GoogleSetupError):
                auth.guardar_token(output, credential())
        self.assertFalse(output.exists())
        self.assertEqual(list(self.root.iterdir()), [])

    def test_token_no_acepta_endpoint_arbitrario(self):
        path = self.root / "token.json"
        path.write_text('{"token_uri":"https://example.invalid"}', encoding="utf-8")
        with self.assertRaises(auth.GoogleSetupError):
            auth.cargar_token(path)

    def test_comprobar_no_abre_navegador_ni_escribe(self):
        path = self.root / "token.json"
        path.write_text("sin modificaciones", encoding="utf-8")
        with patch("autorizar_google.cargar_token", return_value=credential()), \
             patch("autorizar_google.verificar_calendario") as verify, \
             patch("autorizar_google.autorizar_cuenta") as authorize, \
             redirect_stdout(StringIO()):
            self.assertEqual(main(["--token", str(path), "--comprobar"]), 0)
            authorize.assert_not_called()
            verify.assert_called_once()
        self.assertEqual(path.read_text(), "sin modificaciones")

    def test_cli_no_expone_errores_privados(self):
        stream = StringIO()
        with patch("autorizar_google.cargar_token", side_effect=RuntimeError("token-no-exponer")), redirect_stderr(stream):
            self.assertEqual(main(["--token", str(self.root / "token.json"), "--comprobar"]), 1)
        self.assertNotIn("token-no-exponer", stream.getvalue())


if __name__ == "__main__":
    unittest.main()
