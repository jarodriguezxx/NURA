"""Contrato y seguridad de Comunidad sin bases reales ni llamadas a Meta."""
import hashlib
import hmac
import json
import os
import time
import unittest
from datetime import datetime, timedelta, timezone
from io import BytesIO
from unittest.mock import Mock, patch
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit

import jwt
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.modules.autenticacion.service import SECRET_KEY
from app.modules.comunidad import security, service

PAGE = "123456"


def post(number, **extra):
    return {"id": f"{PAGE}_{number}", "message": f"Publicación {number}", **extra}


class FacebookTests(unittest.TestCase):
    def setUp(self):
        service._cache.clear()
        security._buckets.clear()
        self.env = patch.dict(os.environ, AUTH_MODE="demo", FACEBOOK_PAGE_ID=PAGE,
                              FACEBOOK_PAGE_ACCESS_TOKEN="token-sintetico-privado", FACEBOOK_APP_SECRET="")
        self.env.start()
        self.addCleanup(self.env.stop)
        opener_patch = patch.object(service, "build_opener")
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
        service._cache.clear()
        self.response.read.return_value = json.dumps(payload).encode()

    def get(self, cursor=None):
        return self.client.get("/api/facebook/posts", headers=self.headers, params={"cursor": cursor} if cursor else {})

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

    def test_empty_feed_and_no_browser_cache(self):
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"posts": [], "next_cursor": None})
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_feed_only_exposes_whitelisted_fields(self):
        self.set_payload({"data": [post(1, message="Hola\n<script>no ejecutar</script>",
                                       created_time="2026-11-10T12:00:00+0000",
                                       permalink_url="https://www.facebook.com/123456/posts/1",
                                       full_picture="https://scontent.example.fbcdn.net/imagen.jpg", access_token="no-publicar")],
                          "paging": {"next": "https://example.org/?access_token=no-publicar", "cursors": {"after": "continuacion"}}})
        response = self.get()
        self.assertEqual(response.status_code, 200)
        item = response.json()["posts"][0]
        self.assertEqual(set(item), {"id", "message", "created_time", "permalink_url", "full_picture", "pinned"})
        self.assertEqual(item["message"], "Hola\n<script>no ejecutar</script>")
        self.assertNotIn("no-publicar", response.text)
        self.assertNotIn("example.org", response.text)
        self.assertIn("next_cursor", response.json())

    def test_optional_fields(self):
        self.set_payload({"data": [{"id": f"{PAGE}_1"}]})
        self.assertIsNone(self.get().json()["posts"][0]["message"])

    def test_fixed_page_query_timeout_and_private_header(self):
        self.get()
        request = self.opener.open.call_args.args[0]
        self.assertTrue(request.full_url.startswith(f"https://graph.facebook.com/v26.0/{PAGE}/posts?"))
        self.assertIn("limit=6", request.full_url)
        self.assertNotIn("token", request.full_url)
        self.assertEqual(request.get_header("Authorization"), "Bearer token-sintetico-privado")
        self.assertLessEqual(self.opener.open.call_args.kwargs["timeout"], 5)
        self.assertIsInstance(self.build_opener.call_args.args[0], service.NoRedirect)
        self.assertEqual(self.response.read.call_args.args[0], 2_000_001)

    def test_appsecret_proof_is_hmac_and_never_returned(self):
        with patch.dict(os.environ, FACEBOOK_APP_SECRET="secreto-sintetico"):
            response = self.get()
        query = parse_qs(urlsplit(self.opener.open.call_args.args[0].full_url).query)
        expected = hmac.new(b"secreto-sintetico", b"token-sintetico-privado", hashlib.sha256).hexdigest()
        self.assertEqual(query["appsecret_proof"], [expected])
        self.assertNotIn(expected, response.text)
        self.assertNotIn("secreto", response.text)

    def test_never_redirects_page_token(self):
        self.assertIsNone(service.NoRedirect().redirect_request(None, None, 302, "Found", {}, "https://other.example.org"))
        self.opener.open.side_effect = HTTPError("https://example.org", 302, "Found", {}, BytesIO(b"private"))
        self.assertEqual(self.get().status_code, 502)

    def test_configuration_missing_or_invalid_does_not_contact_meta(self):
        for changes in ({"FACEBOOK_PAGE_ID": ""}, {"FACEBOOK_PAGE_ACCESS_TOKEN": ""},
                        {"FACEBOOK_PAGE_ID": "../other"}, {"FACEBOOK_PAGE_ID": "https://other.example.org"},
                        {"FACEBOOK_PAGE_ACCESS_TOKEN": "uno\ndos"}, {"FACEBOOK_APP_SECRET": "uno\ndos"}):
            with self.subTest(changes=list(changes)), patch.dict(os.environ, changes):
                self.assertEqual(self.get().status_code, 503)
        self.build_opener.assert_not_called()

    def test_facebook_errors_are_sanitized(self):
        for code in (400, 401, 403, 429, 500):
            with self.subTest(code=code):
                service._cache.clear()
                self.opener.open.side_effect = HTTPError("https://example.org?token=privado", code,
                                                       "token-sintetico-privado", {}, BytesIO(b"respuesta privada de Meta"))
                response = self.get()
                self.assertEqual(response.status_code, 502)
                self.assertNotIn("privad", response.text)
                self.assertNotIn("example.org", response.text)

    def test_network_and_timeout_errors_are_sanitized(self):
        for error in (URLError("token-sintetico-privado"), TimeoutError("privado"), OSError("privado")):
            with self.subTest(error=type(error).__name__):
                service._cache.clear()
                self.opener.open.side_effect = error
                response = self.get()
                self.assertEqual(response.status_code, 502)
                self.assertNotIn("privado", response.text)

    def test_malformed_responses_fail_closed(self):
        for raw in (b"not-json", b"[]", b"{}", b'{"data":{}}', b'{"data":[null]}', b'{"data":[{}]}', b"x" * 2_000_001):
            with self.subTest(size=len(raw)):
                service._cache.clear()
                self.response.read.return_value = raw
                self.assertEqual(self.get().status_code, 502)

    def test_unsafe_links_fail_closed(self):
        for field in ("permalink_url", "full_picture"):
            for url in ("javascript:alert(1)", "http://facebook.com/a", "https://user:password@facebook.com/a",
                        "//facebook.com/a", "https://facebook.com.evil.org/a", "https://evilfacebook.com/a",
                        "https://127.0.0.1/a", "https://facebook.com:8443/a", "https://facebook.com:bad/a"):
                with self.subTest(field=field, url=url):
                    self.set_payload({"data": [post(1, **{field: url})]})
                    self.assertEqual(self.get().status_code, 502)

    def test_oversized_feed_rejected(self):
        self.set_payload({"data": [post(index) for index in range(7)]})
        self.assertEqual(self.get().status_code, 502)

    def test_foreign_page_post_rejected(self):
        self.set_payload({"data": [{"id": "999_1"}]})
        self.assertEqual(self.get().status_code, 502)

    def test_reuses_existing_specialist_authentication(self):
        session = self.client.post("/login", json={"correo": "nutriologa@nura.com", "password": "demo123"})
        response = self.client.get("/api/facebook/posts", headers={"Authorization": "Bearer " + session.json()["access_token"]})
        self.assertEqual(response.status_code, 200)

    def test_cache_coalesces_requests_and_rotating_token_invalidates_it(self):
        self.get()
        self.get()
        self.assertEqual(self.opener.open.call_count, 1)
        with patch.dict(os.environ, FACEBOOK_PAGE_ACCESS_TOKEN="otro-token-sintetico"):
            self.get()
        self.assertEqual(self.opener.open.call_count, 2)

    def test_failures_have_short_negative_cache(self):
        self.opener.open.side_effect = TimeoutError()
        self.assertEqual(self.get().status_code, 502)
        self.assertEqual(self.get().status_code, 502)
        self.assertEqual(self.opener.open.call_count, 1)

    def test_cache_has_bounded_size(self):
        config = service._settings()
        with patch.object(service, "check_rate"):
            for index in range(140):
                service._graph(f"{PAGE}/posts", {"after": str(index)}, config, time.monotonic() + 12)
        self.assertLessEqual(len(service._cache), 128)
        self.opener.open.side_effect = TimeoutError()
        with self.assertRaises(HTTPException):
            service._graph(f"{PAGE}/posts", {"after": "failure"}, config, time.monotonic() + 12)
        self.assertLessEqual(len(service._cache), 128)

    def test_read_rate_limit(self):
        for _ in range(30):
            self.assertEqual(self.get().status_code, 200)
        response = self.get()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.headers["retry-after"], "60")

    def test_provider_rate_limit(self):
        for _ in range(60):
            security.check_rate("facebook-provider", 60)
        with self.assertRaises(HTTPException) as error:
            security.check_rate("facebook-provider", 60)
        self.assertEqual(error.exception.status_code, 429)

    def test_expired_deadline_does_not_contact_meta(self):
        with self.assertRaises(HTTPException):
            service._graph(f"{PAGE}/posts", {}, service._settings(), time.monotonic() - 1)
        self.build_opener.assert_not_called()

    def test_signed_cursor_roundtrip_and_no_provider_url(self):
        self.set_payload({"data": [post(i) for i in range(6)],
                          "paging": {"next": "https://evil.org/?access_token=no-publicar", "cursors": {"after": "AFTER"}}})
        cursor = self.get().json()["next_cursor"]
        self.assertEqual(security.decode_cursor(cursor, PAGE, []), "AFTER")
        self.set_payload({"data": [post(7)]})
        response = self.get(cursor)
        self.assertEqual(response.status_code, 200)
        request = self.opener.open.call_args.args[0]
        self.assertIn("after=AFTER", request.full_url)
        self.assertTrue(request.full_url.startswith("https://graph.facebook.com/"))

    def test_cursor_rejects_tampering_expiry_page_and_session_token(self):
        cursor = security.encode_cursor("AFTER", PAGE, [])
        expired = jwt.encode({"after": "AFTER", "page": PAGE, "revision": security.revision([]),
                              "aud": "facebook-feed", "iss": "nura", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
                             security._KEY, algorithm="HS256")
        for bad in (cursor + "x", expired, security.encode_cursor("AFTER", "999", []), self.headers["Authorization"][7:]):
            with self.subTest(kind=bad[:10]):
                self.assertEqual(self.get(bad).status_code, 422)
        self.build_opener.assert_not_called()

    def test_cursor_rejects_changed_pin_selection(self):
        cursor = security.encode_cursor("AFTER", PAGE, [])
        with patch.object(service.storage, "list_pins", return_value=[{"post_id": f"{PAGE}_99", "posicion": 1}]):
            self.assertEqual(self.get(cursor).status_code, 409)
        self.build_opener.assert_not_called()

    def test_old_pins_are_first_and_fill_to_six_without_duplicates(self):
        pins = [{"post_id": f"{PAGE}_99", "posicion": 1}, {"post_id": f"{PAGE}_98", "posicion": 2}]
        def graph(relative, params, *args, **kwargs):
            if "/" not in relative:
                return {"id": relative, "from": {"id": PAGE}}
            if "after" not in params:
                self.assertEqual(params["limit"], 4)
                return {"data": [post(99), post(1), post(2), post(3)],
                        "paging": {"next": "ignored", "cursors": {"after": "NEXT"}}}
            self.assertEqual(params["limit"], 1)
            return {"data": [post(4)]}
        with patch.object(service.storage, "list_pins", return_value=pins), patch.object(service, "_graph", side_effect=graph):
            data = self.get().json()["posts"]
        self.assertEqual([p["id"] for p in data], [f"{PAGE}_{i}" for i in (99, 98, 1, 2, 3, 4)])
        self.assertEqual([p["pinned"] for p in data], [True, True, False, False, False, False])

    def test_pagination_excludes_pins_without_refetching_details(self):
        pins = [{"post_id": f"{PAGE}_99", "posicion": 1}]
        cursor = security.encode_cursor("AFTER", PAGE, pins)
        self.set_payload({"data": [post(1)]})
        with patch.object(service.storage, "list_pins", return_value=pins), patch.object(service, "_detail") as detail:
            self.assertEqual(self.get(cursor).status_code, 200)
            detail.assert_not_called()

    def test_deleted_pinned_post_is_not_served_from_database(self):
        pins = [{"post_id": f"{PAGE}_99", "posicion": 1}]
        with patch.object(service.storage, "list_pins", return_value=pins), patch.object(service, "_detail", return_value=None):
            self.set_payload({"data": [post(i) for i in range(6)]})
            self.assertEqual(len(self.get().json()["posts"]), 6)

    def test_missing_detail_is_not_confused_with_provider_failure(self):
        for code, subcode, expected in ((100, 33, None), (190, 463, 502)):
            service._cache.clear()
            body = json.dumps({"error": {"code": code, "error_subcode": subcode}}).encode()
            self.opener.open.side_effect = HTTPError("private", 400, "private", {}, BytesIO(body))
            if expected is None:
                self.assertIsNone(service._detail(f"{PAGE}_1", service._settings(), time.monotonic() + 12))
            else:
                with self.assertRaises(HTTPException) as error:
                    service._detail(f"{PAGE}_1", service._settings(), time.monotonic() + 12)
                self.assertEqual(error.exception.status_code, expected)

    def test_detail_checks_from_and_exact_id(self):
        for payload in (post(1, **{"from": {"id": "999"}}), post(1), post(2, **{"from": {"id": PAGE}})):
            self.set_payload(payload)
            with self.assertRaises(HTTPException):
                service._detail(f"{PAGE}_1", service._settings(), time.monotonic() + 12)

    def test_pin_routes_reject_anonymous_patient_and_specialist(self):
        specialist = self.client.post("/login", json={"correo": "nutriologa@nura.com", "password": "demo123"}).json()["access_token"]
        for headers in ({}, self.headers, {"Authorization": "Bearer " + specialist}):
            for method, path in (("GET", "/api/facebook/pins"), ("POST", f"/api/facebook/pins/{PAGE}_1"),
                                 ("DELETE", f"/api/facebook/pins/{PAGE}_1")):
                self.assertEqual(self.client.request(method, path, headers=headers).status_code, 401)
        self.build_opener.assert_not_called()

    def test_admin_token_must_correspond_to_existing_admin(self):
        token = jwt.encode({"sub": "77", "rol": "Admin", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)}, SECRET_KEY, algorithm="HS256")
        with patch("app.modules.autenticacion.service.connection") as conn:
            conn.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = None
            response = self.client.get("/api/facebook/pins", headers={"Authorization": "Bearer " + token})
        self.assertEqual(response.status_code, 401)

    def test_admin_write_route_uses_verified_admin_and_rate_limit(self):
        token = jwt.encode({"sub": "77", "rol": "Admin", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)}, SECRET_KEY, algorithm="HS256")
        with patch("app.modules.autenticacion.service.connection") as conn, patch("app.modules.comunidad.routes.change_pin", return_value=[]) as change:
            conn.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = {"id_admin": 77}
            headers = {"Authorization": "Bearer " + token}
            for _ in range(10):
                self.assertEqual(self.client.post(f"/api/facebook/pins/{PAGE}_1", headers=headers).status_code, 200)
            self.assertEqual(self.client.post(f"/api/facebook/pins/{PAGE}_1", headers=headers).status_code, 429)
            change.assert_called_with(f"{PAGE}_1", 77, True, "Admin")

    def test_unpin_works_without_meta_token(self):
        with patch.dict(os.environ, FACEBOOK_PAGE_ACCESS_TOKEN=""), patch.object(service.storage, "set_pin", return_value=[]) as write:
            self.assertEqual(service.change_pin(f"{PAGE}_1", 77, False), [])
            write.assert_called_once_with(PAGE, f"{PAGE}_1", 77, False, "Admin")
        self.build_opener.assert_not_called()

    def test_pin_id_validation_happens_before_provider_or_storage_write(self):
        with patch.object(service.storage, "set_pin") as write:
            for invalid in ("999_1", "../private", f"{PAGE}_1?token=private", "x" * 200):
                with self.assertRaises(HTTPException) as error:
                    service.change_pin(invalid, 77, True)
                self.assertEqual(error.exception.status_code, 422)
            write.assert_not_called()
        self.build_opener.assert_not_called()


if __name__ == "__main__":
    unittest.main()
