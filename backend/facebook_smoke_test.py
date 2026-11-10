"""Contrato HTTP de Facebook sin bases reales ni llamadas a Meta."""
import json
import os
import unittest
from datetime import datetime, timedelta, timezone
from io import BytesIO
from unittest.mock import Mock, patch
from urllib.error import HTTPError, URLError

import jwt
from fastapi.testclient import TestClient

from app.main import app
from app.modules.autenticacion.service import SECRET_KEY
from app.modules.comunidad.service import NoRedirect


class FacebookTests(unittest.TestCase):
    def setUp(self):
        config = patch.dict(os.environ, AUTH_MODE="demo", FACEBOOK_PAGE_ID="123456",
                            FACEBOOK_PAGE_ACCESS_TOKEN="token-sintetico-privado")
        config.start()
        self.addCleanup(config.stop)
        opener_patch = patch("app.modules.comunidad.service.build_opener")
        self.build_opener = opener_patch.start()
        self.addCleanup(opener_patch.stop)
        self.opener = self.build_opener.return_value
        self.response = Mock()
        self.opener.open.return_value.__enter__.return_value = self.response
        self.set_payload({"data": []})
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        session = self.client.post("/login", json={"correo": "demo@nura.com", "password": "demo123"})
        self.headers = {"Authorization": "Bearer " + session.json()["access_token"]}

    def set_payload(self, payload):
        self.response.read.return_value = json.dumps(payload).encode()

    def get(self):
        return self.client.get("/api/facebook/posts", headers=self.headers)

    def test_requires_session_before_contacting_facebook(self):
        self.assertEqual(self.client.get("/api/facebook/posts").status_code, 401)
        self.build_opener.assert_not_called()

    def test_rejects_invalid_expired_and_forged_tokens(self):
        tokens = ["invalido", jwt.encode({"sub": "demo@nura.com", "exp": datetime.now(timezone.utc) - timedelta(seconds=1)},
                                        SECRET_KEY, algorithm="HS256"),
                  jwt.encode({"sub": "demo@nura.com", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
                             "otra-clave-sintetica-para-pruebas-32", algorithm="HS256")]
        for index, token in enumerate(tokens):
            with self.subTest(token_type=index):
                self.assertEqual(self.client.get("/api/facebook/posts", headers={"Authorization": "Bearer " + token}).status_code, 401)
        self.build_opener.assert_not_called()

    def test_empty_feed(self):
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    def test_feed_only_exposes_whitelisted_fields(self):
        self.set_payload({"data": [{"id": "123_456", "message": "Hola\nComunidad <script>no ejecutar</script>",
                                  "created_time": "2026-11-10T12:00:00+0000",
                                  "permalink_url": "https://www.facebook.com/123/posts/456",
                                  "full_picture": "https://example.org/imagen.jpg",
                                  "access_token": "no-publicar"}],
                          "paging": {"next": "https://example.org/?access_token=no-publicar"}})
        response = self.get()
        self.assertEqual(response.status_code, 200)
        post = response.json()[0]
        self.assertEqual(set(post), {"id", "message", "created_time", "permalink_url", "full_picture"})
        self.assertEqual(post["message"], "Hola\nComunidad <script>no ejecutar</script>")
        self.assertNotIn("no-publicar", response.text)

    def test_optional_fields(self):
        self.set_payload({"data": [{"id": "solo-id"}]})
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()[0]["message"])

    def test_fixed_page_query_timeout_and_private_header(self):
        self.get()
        request = self.opener.open.call_args.args[0]
        self.assertTrue(request.full_url.startswith("https://graph.facebook.com/v26.0/123456/posts?"))
        self.assertIn("limit=10", request.full_url)
        self.assertNotIn("token", request.full_url)
        self.assertEqual(request.get_header("Authorization"), "Bearer token-sintetico-privado")
        self.assertEqual(self.opener.open.call_args.kwargs["timeout"], 10)
        self.assertIsInstance(self.build_opener.call_args.args[0], NoRedirect)
        self.assertEqual(self.response.read.call_args.args[0], 2_000_001)

    def test_never_redirects_page_token(self):
        self.assertIsNone(NoRedirect().redirect_request(None, None, 302, "Found", {}, "https://other.example.org"))
        self.opener.open.side_effect = HTTPError("https://example.org", 302, "Found", {}, BytesIO(b"private"))
        self.assertEqual(self.get().status_code, 502)

    def test_configuration_missing_or_invalid_does_not_contact_meta(self):
        for changes in ({"FACEBOOK_PAGE_ID": ""}, {"FACEBOOK_PAGE_ACCESS_TOKEN": ""},
                        {"FACEBOOK_PAGE_ID": "../other"}, {"FACEBOOK_PAGE_ID": "https://other.example.org"},
                        {"FACEBOOK_PAGE_ACCESS_TOKEN": "uno\ndos"}):
            with self.subTest(changes=list(changes)), patch.dict(os.environ, changes):
                self.assertEqual(self.get().status_code, 503)
        self.build_opener.assert_not_called()

    def test_facebook_errors_are_sanitized(self):
        for code in (400, 401, 403, 429, 500):
            with self.subTest(code=code):
                self.opener.open.side_effect = HTTPError("https://example.org?token=privado", code,
                                                       "token-sintetico-privado", {}, BytesIO(b"respuesta privada de Meta"))
                response = self.get()
                self.assertEqual(response.status_code, 502)
                self.assertNotIn("privad", response.text)
                self.assertNotIn("example.org", response.text)

    def test_network_and_timeout_errors_are_sanitized(self):
        for error in (URLError("token-sintetico-privado"), TimeoutError("privado"), OSError("privado")):
            with self.subTest(error=type(error).__name__):
                self.opener.open.side_effect = error
                response = self.get()
                self.assertEqual(response.status_code, 502)
                self.assertNotIn("privado", response.text)

    def test_malformed_responses_fail_closed(self):
        for raw in (b"not-json", b"[]", b"{}", b'{"data":{}}', b'{"data":[null]}', b'{"data":[{}]}', b"x" * 2_000_001):
            with self.subTest(size=len(raw)):
                self.response.read.return_value = raw
                self.assertEqual(self.get().status_code, 502)

    def test_unsafe_links_fail_closed(self):
        for field in ("permalink_url", "full_picture"):
            for url in ("javascript:alert(1)", "http://example.org/a", "https://user:password@example.org/a", "//example.org/a"):
                with self.subTest(field=field, url=url):
                    self.set_payload({"data": [{"id": "1", field: url}]})
                    self.assertEqual(self.get().status_code, 502)

    def test_never_returns_more_than_ten_posts(self):
        self.set_payload({"data": [{"id": str(index)} for index in range(12)]})
        self.assertEqual(len(self.get().json()), 10)

    def test_reuses_existing_specialist_authentication(self):
        session = self.client.post("/login", json={"correo": "nutriologa@nura.com", "password": "demo123"})
        response = self.client.get("/api/facebook/posts", headers={"Authorization": "Bearer " + session.json()["access_token"]})
        self.assertEqual(response.status_code, 200)


if __name__ == "__main__":
    unittest.main()
