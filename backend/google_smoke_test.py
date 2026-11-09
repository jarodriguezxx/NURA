"""Google integration tests: real signature verification, local RSA key, isolated PostgreSQL only.
The Google certificate transport is replaced in tests, never in application code.
"""
import json
import os
import secrets
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch
import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from app.main import app
from app.modules.autenticacion.database import connection
from app.modules.autenticacion import google_service as service
from app.modules.autenticacion.service import HASHER, SECRET_KEY

CLIENT_ID = "nura-test.apps.googleusercontent.com"
ORIGIN = "http://localhost:5173"


class GoogleLoginTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get("DB_NAME", "").startswith("nura_auth_test_"), "Use a temporary database, never auth_db"
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.public = cls.key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()

    def setUp(self):
        self.env = patch.dict(os.environ, {"GOOGLE_CLIENT_ID": CLIENT_ID, "AUTH_MODE": "postgres", "FRONTEND_ORIGIN": ORIGIN})
        self.env.start()
        self.transport = patch.object(service.BoundedGoogleRequest, "__call__", return_value=SimpleNamespace(status=200, data=json.dumps({"test-key": self.public}).encode()))
        self.transport.start()
        self.client = TestClient(app, base_url="http://localhost:8000", headers={"Origin": ORIGIN})
        self.subject = secrets.token_hex(12)
        self.email = self.subject + "@gmail.com"

    def tearDown(self):
        self.client.close()
        self.transport.stop()
        self.env.stop()

    def challenge(self):
        response = self.client.post("/auth/google/challenge")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("HttpOnly", response.headers["set-cookie"])
        self.assertIn("SameSite=strict", response.headers["set-cookie"])
        return response.json()["nonce"]

    def token(self, nonce, /, **overrides):
        now = int(time.time())
        claims = {"aud": CLIENT_ID, "iss": "https://accounts.google.com", "sub": self.subject,
                  "email": self.email, "email_verified": True, "name": "Paciente Google",
                  "iat": now - 5, "exp": now + 300, "nonce": nonce, **overrides}
        return jwt.encode(claims, self.key, algorithm="RS256", headers={"kid": "test-key"})

    def login(self, nonce, /, **overrides):
        return self.client.post("/auth/google", json={"credential": self.token(nonce, **overrides)})

    def test_create_login_profile_and_replay(self):
        nonce = self.challenge()
        signed = self.token(nonce)
        cookie = self.client.cookies.get(service.COOKIE)
        response = self.client.post("/auth/google", json={"credential": signed})
        self.assertEqual(response.status_code, 200, response.text)
        profile = self.client.get("/perfil", headers={"Authorization": "Bearer " + response.json()["access_token"]}).json()
        self.assertEqual({key: profile[key] for key in ("nombre", "correo", "rol")}, {"nombre": "Paciente Google", "correo": self.email, "rol": "Paciente"})
        self.client.cookies.set(service.COOKIE, cookie, domain="localhost.local", path=service.COOKIE_PATH)
        self.assertEqual(self.client.post("/auth/google", json={"credential": signed}).status_code, 401)
        with connection() as conn:
            row = conn.execute("SELECT u.contrasena,s.sujeto_proveedor FROM public.usuario u JOIN public.cuenta_social s USING(id_usuario) WHERE correo=%s", (self.email,)).fetchone()
            self.assertTrue(row["contrasena"].startswith("$argon2id$"))
            self.assertEqual(row["sujeto_proveedor"], self.subject)
        # Identity remains stable even when Google subsequently returns a different email/name.
        nonce = self.challenge()
        self.assertEqual(self.login(nonce, email="different@gmail.com", name="Otro nombre").status_code, 200)
        with connection() as conn:
            count = conn.execute("SELECT count(*) AS n FROM public.cuenta_social WHERE sujeto_proveedor=%s", (self.subject,)).fetchone()["n"]
            self.assertEqual(count, 1)

    def test_existing_password_account_not_linked(self):
        with connection() as conn:
            conn.execute("INSERT INTO public.usuario(nombre,correo,contrasena,tipo) VALUES (%s,%s,%s,'Paciente')", ("Cuenta local", self.email, HASHER.hash("password-de-prueba-123")))
        self.assertEqual(self.login(self.challenge()).status_code, 409)
        with connection() as conn:
            self.assertIsNone(conn.execute("SELECT 1 FROM public.cuenta_social WHERE sujeto_proveedor=%s", (self.subject,)).fetchone())
        response = self.client.post("/login", json={"correo": self.email, "password": "password-de-prueba-123"})
        self.assertEqual(response.status_code, 200)

    def local_account(self, role="Paciente"):
        password = "password-de-prueba-123"
        with connection() as conn:
            row = conn.execute("INSERT INTO public.usuario(nombre,correo,contrasena,tipo) VALUES (%s,%s,%s,%s) RETURNING id_usuario", ("Cuenta conservada", self.email, HASHER.hash(password), role)).fetchone()
            if role.lower() in ("nutrióloga", "psicóloga"):
                # /perfil joins especialistas for specialist accounts (migration 004).
                conn.execute("INSERT INTO public.especialistas(id_usuario) VALUES (%s)", (row["id_usuario"],))
        result = self.client.post("/login", json={"correo": self.email, "password": password})
        self.assertEqual(result.status_code, 200)
        return row["id_usuario"], password, {"Authorization": "Bearer " + result.json()["access_token"]}

    def test_link_preserves_account_password_and_role(self):
        user_id, password, headers = self.local_account("Nutrióloga")
        self.assertFalse(self.client.get("/auth/google/link", headers=headers).json()["linked"])
        nonce = self.challenge()
        signed = self.token(nonce)
        cookie = self.client.cookies.get(service.COOKIE)
        result = self.client.post("/auth/google/link", headers=headers, json={"credential": signed, "password": password})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertTrue(self.client.get("/auth/google/link", headers=headers).json()["linked"])
        self.client.cookies.set(service.COOKIE, cookie, domain="localhost.local", path=service.COOKIE_PATH)
        self.assertEqual(self.client.post("/auth/google/link", headers=headers, json={"credential": signed, "password": password}).status_code, 401)
        result = self.login(self.challenge())
        self.assertEqual(result.status_code, 200)
        profile = self.client.get("/perfil", headers={"Authorization": "Bearer " + result.json()["access_token"]}).json()
        self.assertEqual({key: profile[key] for key in ("nombre", "correo", "rol")}, {"nombre": "Cuenta conservada", "correo": self.email, "rol": "Nutrióloga"})
        self.assertEqual(self.client.post("/login", json={"correo": self.email, "password": password}).status_code, 200)
        with connection() as conn:
            self.assertEqual(conn.execute("SELECT id_usuario FROM public.cuenta_social WHERE sujeto_proveedor=%s", (self.subject,)).fetchone()["id_usuario"], user_id)

    def test_link_rejects_missing_expired_session_password_and_other_email(self):
        _, password, headers = self.local_account()
        self.assertEqual(self.client.get("/auth/google/link").status_code, 401)
        nonce = self.challenge()
        payload = {"credential": self.token(nonce), "password": password}
        self.assertEqual(self.client.post("/auth/google/link", json=payload).status_code, 401)
        expired = jwt.encode({"sub": "1", "exp": int(time.time())-60}, SECRET_KEY, algorithm="HS256")
        self.assertEqual(self.client.post("/auth/google/link", headers={"Authorization": "Bearer "+expired}, json=payload).status_code, 401)
        self.assertEqual(self.client.post("/auth/google/link", headers=headers, json={**payload, "password": "incorrecta"}).status_code, 401)
        self.assertEqual(self.client.post("/auth/google/link", headers=headers, json={"credential": self.token(nonce, email="otra@gmail.com"), "password": password}).status_code, 409)
        self.assertEqual(self.client.post("/auth/google/link", headers={**headers, "Origin": "https://attacker.invalid"}, json=payload).status_code, 403)
        self.assertFalse(self.client.get("/auth/google/link", headers=headers).json()["linked"])

    def test_link_rejects_identity_owned_by_another_account(self):
        self.assertEqual(self.login(self.challenge()).status_code, 200)
        self.email = secrets.token_hex(12)+"@gmail.com"
        _, password, headers = self.local_account()
        result = self.client.post("/auth/google/link", headers=headers, json={"credential": self.token(self.challenge()), "password": password})
        self.assertEqual(result.status_code, 409)
        self.assertFalse(self.client.get("/auth/google/link", headers=headers).json()["linked"])

    def test_invalid_claims_and_signatures_create_no_users(self):
        for changes in ({"aud": "other-client"}, {"iss": "https://attacker.invalid"},
                        {"exp": int(time.time()) - 60}, {"nonce": "wrong"},
                        {"email_verified": False}, {"email": "invalid"}, {"sub": ""}):
            with self.subTest(changes=changes):
                nonce = self.challenge()
                self.assertIn(self.login(nonce, **changes).status_code, (401, 422))
        nonce = self.challenge()
        forged = jwt.encode({"aud": CLIENT_ID, "sub": self.subject, "nonce": nonce}, "untrusted-key-at-least-32-characters", algorithm="HS256", headers={"kid": "test-key"})
        self.assertEqual(self.client.post("/auth/google", json={"credential": forged}).status_code, 401)
        with connection() as conn:
            self.assertIsNone(conn.execute("SELECT 1 FROM public.usuario WHERE correo=%s", (self.email,)).fetchone())

    def test_origin_cookie_and_expiration(self):
        self.assertEqual(self.client.post("/auth/google/challenge", headers={"Origin": "https://attacker.invalid"}).status_code, 403)
        nonce = self.challenge()
        self.assertEqual(self.client.post("/auth/google", headers={"Origin": "https://attacker.invalid"}, json={"credential": self.token(nonce)}).status_code, 403)
        self.client.cookies.clear()
        self.assertEqual(self.login(nonce).status_code, 401)
        nonce = self.challenge()
        with connection() as conn:
            conn.execute("UPDATE public.google_login_nonce SET expires_at=now()-interval '1 second' WHERE nonce_hash=%s", (service._digest(nonce),))
        self.assertEqual(self.login(nonce).status_code, 401)

    def test_third_party_email_requires_local_registration(self):
        self.assertEqual(self.login(self.challenge(), email="user@example.com").status_code, 403)
        self.assertEqual(self.login(self.challenge(), email=self.subject+"@example.com", hd="example.com").status_code, 200)

    def test_disabled_and_verifier_unavailable(self):
        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": ""}):
            self.assertEqual(self.client.get("/auth/google/config").json(), {"enabled": False, "client_id": None})
            self.assertEqual(self.client.post("/auth/google/challenge").status_code, 503)
        nonce = self.challenge()
        from google.auth.exceptions import TransportError
        with patch.object(service.BoundedGoogleRequest, "__call__", side_effect=TransportError("offline")):
            self.assertEqual(self.login(nonce).status_code, 503)
        # A failed network verification has not consumed the challenge.
        self.assertEqual(self.login(nonce).status_code, 200)

if __name__ == "__main__":
    unittest.main()
