"""Profile self-service tests: update, password change, avatar images and account deletion.

Runs only on a temporary database whose DB_NAME starts with nura_auth_test_; it never
touches auth_db. Google certificates are replaced by an ephemeral RSA key inside tests.
"""
import base64
import json
import os
import time
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import patch
import jwt
import psycopg
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from app.main import app
from app.modules.autenticacion import google_service as service
from app.modules.autenticacion.service import HASHER
from psycopg.rows import dict_row

CLIENT_ID = "nura-test.apps.googleusercontent.com"
ORIGIN = "http://localhost:5173"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")


class ProfileTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get("DB_NAME", "").startswith("nura_auth_test_"), "Use a temporary database, never auth_db"
        cls.env = patch.dict(os.environ, {"GOOGLE_CLIENT_ID": CLIENT_ID, "AUTH_MODE": "postgres", "FRONTEND_ORIGIN": ORIGIN})
        cls.env.start()
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.public = cls.key.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
        cls.transport = patch.object(service.BoundedGoogleRequest, "__call__",
                                     return_value=SimpleNamespace(status=200, data=json.dumps({"test-key": cls.public}).encode()))
        cls.transport.start()
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.transport.stop()
        cls.env.stop()

    def setUp(self):
        suffix = uuid.uuid4().hex[:8]
        self.correo = f"perfil_{suffix}@cuentas.nura.dev"

    def auth(self, token):
        return {"Authorization": "Bearer " + token, "Origin": ORIGIN}

    def cuenta_local(self, contrasena="Clave-larga-2026", correo=None):
        correo = correo or self.correo
        registro = self.client.post("/registro", json={"nombre": "Alma Perfil", "correo": correo, "password": contrasena})
        self.assertEqual(registro.status_code, 201, registro.text)
        session = self.client.post("/login", json={"correo": correo, "password": contrasena})
        self.assertEqual(session.status_code, 200, session.text)
        return session.json()["access_token"]

    def challenge(self):
        response = self.client.post("/auth/google/challenge", headers={"Origin": ORIGIN})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["nonce"]

    def token(self, nonce, **overrides):
        now = int(time.time())
        claims = {"aud": CLIENT_ID, "iss": "https://accounts.google.com", "sub": "7214",
                  "email": "g.nueva@gmail.com", "email_verified": True, "name": "Paciente Google",
                  "iat": now, "exp": now + 300, "nonce": nonce}
        claims.update(overrides)
        return jwt.encode(claims, self.key, algorithm="RS256", headers={"kid": "test-key"})

    def cuenta_google(self, correo="g.nueva@gmail.com", sub="9182734"):
        nonce = self.challenge()
        response = self.client.post("/auth/google", json={"credential": self.token(nonce, email=correo, sub=sub)},
                                    headers={"Origin": ORIGIN})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["access_token"]

    def test_perfil_incluye_campos_nuevos(self):
        token = self.cuenta_local()
        perfil = self.client.get("/perfil", headers=self.auth(token))
        self.assertEqual(perfil.status_code, 200, perfil.text)
        esperado = {"nombre": "Alma Perfil", "correo": self.correo, "rol": "Paciente"}
        self.assertEqual({k: perfil.json()[k] for k in esperado}, esperado)
        for campo in ("ocupacion", "descripcion", "tiene_avatar", "creada_con_google", "vinculada",
                      "pseudonimo", "usar_pseudonimo", "metas", "telefono"):
            self.assertIn(campo, perfil.json())
        self.assertFalse(perfil.json()["vinculada"])
        self.assertFalse(perfil.json()["creada_con_google"])
        self.assertEqual(perfil.json()["ocupacion"], "")
        self.assertEqual(perfil.json()["metas"], [])
        self.assertTrue(perfil.json()["usar_pseudonimo"])

    def test_actualizar_perfil(self):
        token = self.cuenta_local()
        datos = {"nombre": "Alma Seba", "ocupacion": "  Estudiante universitaria  ", "descripcion": "Me gusta el pan.\nCuido mi descanso."}
        response = self.client.post("/perfil/actualizar", json=datos, headers=self.auth(token))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["nombre"], "Alma Seba")
        self.assertEqual(response.json()["ocupacion"], "Estudiante universitaria")
        self.assertIn("Cuido mi descanso", response.json()["descripcion"])
        despues = self.client.get("/perfil", headers=self.auth(token)).json()
        self.assertEqual(despues["descripcion"], datos["descripcion"].strip())

        # Empty strings clear the fields; whitespace collapses to valid names.
        response = self.client.post("/perfil/actualizar", json={"nombre": "Alma  Seba", "ocupacion": "", "descripcion": " "},
                                    headers=self.auth(token))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["ocupacion"], "")
        self.assertEqual(response.json()["descripcion"], "")

        # Invalid name is rejected without touching the profile.
        self.assertEqual(self.client.post("/perfil/actualizar", json={"nombre": "A", "ocupacion": "", "descripcion": ""},
                                          headers=self.auth(token)).status_code, 422)
        self.assertEqual(self.client.post("/perfil/actualizar", json={"nombre": "x" * 121, "ocupacion": "", "descripcion": ""},
                                          headers=self.auth(token)).status_code, 422)
        self.assertEqual(self.client.post("/perfil/actualizar", json={"nombre": "Largo ok", "extra": "prohibido"},
                                          headers=self.auth(token)).status_code, 422)

    def test_pseudonimo_metas_y_telefono_persisten(self):
        token = self.cuenta_local()
        datos = {"nombre": "Alma Alias", "ocupacion": "", "descripcion": "",
                 "pseudonimo": "Almita", "usar_pseudonimo": True,
                 "metas": ["Comer con más calma", " Dormir mejor "], "telefono": "+52 81 1234 5678"}
        response = self.client.post("/perfil/actualizar", json=datos, headers=self.auth(token))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["pseudonimo"], "Almita")
        self.assertEqual(response.json()["metas"], ["Comer con más calma", "Dormir mejor"])
        self.assertEqual(response.json()["telefono"], "8112345678")

        guardado = self.client.get("/perfil", headers=self.auth(token)).json()
        self.assertEqual(guardado["pseudonimo"], "Almita")
        self.assertEqual(guardado["metas"], ["Comer con más calma", "Dormir mejor"])
        self.assertEqual(guardado["telefono"], "8112345678")

        # Narrow clients (professionals) send only about-fields; private fields survive.
        response = self.client.post("/perfil/actualizar", json={"nombre": "Alma Alias", "ocupacion": "Docente", "descripcion": ""},
                                    headers=self.auth(token))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["telefono"], "8112345678")
        self.assertEqual(response.json()["pseudonimo"], "Almita")

        # Accept separators and the national prefix; storage keeps 10 digits.
        response = self.client.post("/perfil/actualizar",
                                    json={"nombre": "Alma Alias", "telefono": "81-1234-5678"},
                                    headers=self.auth(token))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["telefono"], "8112345678")

        # Clearing empty values erases them again.
        response = self.client.post("/perfil/actualizar",
                                    json={"nombre": "Alma Alias", "pseudonimo": "", "usar_pseudonimo": False, "metas": [], "telefono": ""},
                                    headers=self.auth(token))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["pseudonimo"], "")
        self.assertFalse(response.json()["usar_pseudonimo"])
        self.assertEqual(response.json()["metas"], [])
        self.assertEqual(response.json()["telefono"], "")

        # Validation boundaries.
        self.assertEqual(self.client.post("/perfil/actualizar",
                                          json={"nombre": "Alma Alias", "metas": ["a", "b", "c", "d", "e", "f"]},
                                          headers=self.auth(token)).status_code, 422)
        self.assertEqual(self.client.post("/perfil/actualizar",
                                          json={"nombre": "Alma Alias", "telefono": "hola"},
                                          headers=self.auth(token)).status_code, 422)
        self.assertEqual(self.client.post("/perfil/actualizar",
                                          json={"nombre": "Alma Alias", "telefono": "123"},
                                          headers=self.auth(token)).status_code, 422)

    def test_actualizar_perfil_exige_sesion(self):
        self.assertEqual(self.client.post("/perfil/actualizar", json={"nombre": "Sin Sesion"}).status_code, 401)
        self.assertEqual(self.client.get("/perfil", headers={"Authorization": "Bearer falsificado"}).status_code, 401)

    def test_avatares(self):
        token = self.cuenta_local()
        self.assertEqual(self.client.get("/perfil/avatar", headers=self.auth(token)).status_code, 404)

        texto = self.client.post("/perfil/avatar", files={"avatar": ("vacio.png", b"", "image/png")}, headers=self.auth(token))
        self.assertEqual(texto.status_code, 422, texto.text)

        rechazado = self.client.post("/perfil/avatar", files={"avatar": ("indice.svg", b"<svg/>", "image/svg+xml")}, headers=self.auth(token))
        self.assertEqual(rechazado.status_code, 415, rechazado.text)

        pesada = self.client.post("/perfil/avatar", files={"avatar": ("grande.png", b"\x00" * (6 * 1024 * 1024 + 1), "image/png")}, headers=self.auth(token))
        self.assertEqual(pesada.status_code, 413, pesada.text)

        subida = self.client.post("/perfil/avatar", files={"avatar": ("foto.png", PNG, "image/png")}, headers=self.auth(token))
        self.assertEqual(subida.status_code, 200, subida.text)
        self.assertTrue(subida.json()["tiene_avatar"])

        foto = self.client.get("/perfil/avatar", headers=self.auth(token))
        self.assertEqual(foto.status_code, 200)
        self.assertEqual(foto.headers["content-type"], "image/png")
        self.assertEqual(foto.content, PNG)
        self.assertEqual(self.client.get("/perfil", headers=self.auth(token)).json()["tiene_avatar"], True)

        reemplazo = self.client.post("/perfil/avatar", files={"avatar": ("otra.png", PNG, "image/webp")}, headers=self.auth(token))
        self.assertEqual(reemplazo.status_code, 200, reemplazo.text)
        self.assertEqual(self.client.get("/perfil/avatar", headers=self.auth(token)).headers["content-type"], "image/webp", reemplazo.text)

        # Replacing updates the same row once; deleting works then reports empty.
        self.assertEqual(self.client.post("/perfil/avatar/eliminar", headers=self.auth(token)).status_code, 200)
        self.assertFalse(self.client.get("/perfil", headers=self.auth(token)).json()["tiene_avatar"])
        self.assertEqual(self.client.get("/perfil/avatar", headers=self.auth(token)).status_code, 404)
        self.assertEqual(self.client.get("/perfil/avatar").status_code, 401)

    def test_cambio_de_contrasena(self):
        token = self.cuenta_local("Una-contrasena-muy-larga-99")
        mal_actual = self.client.post("/perfil/contrasena",
                                      json={"contrasena_actual": "incorrecta", "contrasena": "Nueva-clave-1234"},
                                      headers=self.auth(token))
        self.assertEqual(mal_actual.status_code, 401, mal_actual.text)
        corta = self.client.post("/perfil/contrasena",
                                 json={"contrasena_actual": "Una-contrasena-muy-larga-99", "contrasena": "corta1234"},
                                 headers=self.auth(token))
        self.assertEqual(corta.status_code, 422, corta.text)
        cambio = self.client.post("/perfil/contrasena",
                                  json={"contrasena_actual": "Una-contrasena-muy-larga-99", "contrasena": "Nueva-clave-1234"},
                                  headers=self.auth(token))
        self.assertEqual(cambio.status_code, 200, cambio.text)

        vieja = self.client.post("/login", json={"correo": self.correo, "password": "Una-contrasena-muy-larga-99"})
        self.assertEqual(vieja.status_code, 401)
        nueva = self.client.post("/login", json={"correo": self.correo, "password": "Nueva-clave-1234"})
        self.assertEqual(nueva.status_code, 200, nueva.text)

    def connect(self):
        return psycopg.connect(
            host=os.environ.get("DB_HOST", "127.0.0.1"), port=os.environ.get("DB_PORT", "5433"),
            dbname=os.environ.get("DB_NAME", "auth_db"), user=os.environ.get("DB_USER", "admin"),
            password=os.environ.get("DB_PASSWORD", ""), row_factory=dict_row, connect_timeout=5,
        )

    def cuenta_especialista(self, cedula="NUT-TEST-0001"):
        correo = f"especialista_{uuid.uuid4().hex[:10]}@cuentas.nura.dev"
        with self.connect() as conn:
            fila = conn.execute(
                "INSERT INTO public.usuario (nombre, correo, contrasena, tipo, creada_con_google, must_change_password) "
                "VALUES (%s, %s, %s, %s, false, true) RETURNING id_usuario",
                ("Especialista Prueba", correo, HASHER.hash("Clave-larga-2026"), "Nutrióloga"),
            ).fetchone()
            conn.execute(
                "INSERT INTO public.especialistas (id_usuario, cedula_profesional, telefono, descripcion, estado) "
                "VALUES (%s, %s, %s, %s, true)",
                (fila["id_usuario"], cedula, "5551234567", "Acompañamiento nutricional."),
            )
        session = self.client.post("/login", json={"correo": correo, "password": "Clave-larga-2026"})
        self.assertEqual(session.status_code, 200, session.text)
        return session.json()["access_token"], correo

    def test_especialista_administrada_no_puede_eliminar_su_cuenta(self):
        token, _ = self.cuenta_especialista()
        respuesta = self.client.post("/perfil/eliminar", json={"contrasena": "Clave-larga-2026"}, headers=self.auth(token))
        self.assertEqual(respuesta.status_code, 403, respuesta.text)

    def test_especialista_gestiona_solo_datos_autogestionables(self):
        token, _ = self.cuenta_especialista()
        perfil = self.client.get("/perfil", headers=self.auth(token)).json()
        self.assertEqual(perfil["rol"], "Nutrióloga")
        self.assertEqual(perfil["cedula_profesional"], "NUT-TEST-0001")
        self.assertTrue(perfil["must_change_password"])
        respuesta = self.client.post("/perfil/especialista", json={"telefono": "5551234567", "descripcion": "Acompañamiento nutricional."},
                                    headers=self.auth(token))
        self.assertEqual(respuesta.status_code, 200, respuesta.text)
        actualizado = self.client.get("/perfil", headers=self.auth(token)).json()
        self.assertEqual(actualizado["telefono"], "5551234567")
        self.assertEqual(actualizado["descripcion"], "Acompañamiento nutricional.")
        # La especialista gestiona solo teléfono y descripción; los datos sensibles quedan bloqueados.
        self.assertEqual(self.client.post("/perfil/especialista", json={"nombre": "Otra Persona"}, headers=self.auth(token)).status_code, 422)
        self.assertEqual(self.client.post("/perfil/especialista", json={"cedula_profesional": "MED-1"}, headers=self.auth(token)).status_code, 422)
        # La contraseña temporal se consume con el flujo de cambio obligatorio.
        cambio = self.client.post("/perfil/contrasena", json={"contrasena_actual": "Clave-larga-2026", "contrasena": "Nueva-clave-1234"},
                                  headers=self.auth(token))
        self.assertEqual(cambio.status_code, 200, cambio.text)
        self.assertFalse(self.client.get("/perfil", headers=self.auth(token)).json()["must_change_password"])

    def test_datos_transferencia_solo_nutriologa_y_persistentes(self):
        token, _ = self.cuenta_especialista()
        headers = self.auth(token)
        inicial = self.client.get("/perfil/transferencia", headers=headers)
        self.assertEqual(inicial.status_code, 200, inicial.text)
        self.assertFalse(inicial.json()["completa"])
        self.assertEqual(inicial.json()["clabe"], "")
        self.assertEqual(self.client.put(
            "/perfil/transferencia", json={"banco": "Banco", "titular": "Titular", "clabe": "1234"},
            headers=headers,
        ).status_code, 422)

        cuenta = {"banco": "Banco Uno", "titular": "Nutrióloga Ejemplo", "clabe": "012345678901234567"}
        guardada = self.client.put("/perfil/transferencia", json=cuenta, headers=headers)
        self.assertEqual(guardada.status_code, 200, guardada.text)
        self.assertTrue(guardada.json()["completa"])
        self.assertTrue(guardada.json()["cambio"])
        self.assertIn("pagos pendientes conservan", guardada.json()["politica"])
        recuperada = self.client.get("/perfil/transferencia", headers=headers).json()
        self.assertEqual({key: recuperada[key] for key in cuenta}, cuenta)
        self.assertIsNotNone(recuperada["actualizada_en"])

        paciente = self.cuenta_local()
        self.assertEqual(self.client.get("/perfil/transferencia", headers=self.auth(paciente)).status_code, 403)

    def cuenta_admin(self):
        correo = f"admin_{uuid.uuid4().hex[:10]}@cuentas.nura.dev"
        with self.connect() as conn:
            with conn.transaction():
                conn.execute(
                    "INSERT INTO public.admins (nombre, correo, contrasena) VALUES (%s, %s, %s)",
                    ("Admin Prueba", correo, HASHER.hash("Clave-admin-2026")),
                )
        session = self.client.post("/admin/login", json={"correo": correo, "password": "Clave-admin-2026"})
        self.assertEqual(session.status_code, 200, session.text)
        return session.json()["access_token"], correo

    def test_admin_alta_exige_telefono_de_diez_digitos(self):
        token, _ = self.cuenta_admin()
        base = {"correo": f"nueva_{uuid.uuid4().hex[:10]}@cuentas.nura.dev", "rol": "Psicóloga",
                "cedula_profesional": "PSY-" + uuid.uuid4().hex[:7].upper(), "nombre": "Nueva Especialista"}
        sin_telefono = self.client.post("/admin/especialistas", json=base, headers=self.auth(token))
        self.assertEqual(sin_telefono.status_code, 422, sin_telefono.text)
        self.assertIn("10 dígitos", sin_telefono.json()["detail"], sin_telefono.text)
        for telefono in ["1234", "hola", "81 1234 5678 9012"]:
            respuesta = self.client.post("/admin/especialistas", json={**base, "telefono": telefono}, headers=self.auth(token))
            self.assertEqual(respuesta.status_code, 422, f"{telefono} → {respuesta.text}")
        buena = self.client.post("/admin/especialistas",
                                 json={**base, "telefono": "81-1234-5678", "descripcion": "Atención clínica."},
                                 headers=self.auth(token))
        self.assertEqual(buena.status_code, 201, buena.text)
        self.assertEqual(buena.json()["telefono"], "8112345678")
        id_usuario = buena.json()["id_usuario"]
        edicion = self.client.patch(f"/admin/especialistas/{id_usuario}",
                                    json={"telefono": "+52 81 9581 0000"}, headers=self.auth(token))
        self.assertEqual(edicion.status_code, 200, edicion.text)
        lista = self.client.get("/admin/especialistas", headers=self.auth(token)).json()
        fila = next(item for item in lista if item["id_usuario"] == id_usuario)
        self.assertEqual(fila["telefono"], "8195810000")

    def test_admin_endpoints_exigen_cuenta_administradora(self):
        self.assertEqual(self.client.get("/admin/especialistas").status_code, 401)
        self.assertEqual(self.client.get("/admin/perfil").status_code, 401)
        respuesta = self.client.post("/admin/login", json={"correo": "admin-provisional-xyz@example.com", "password": "cualquier-clave-123"})
        self.assertEqual(respuesta.status_code, 401, respuesta.text)

    def test_eliminar_cuenta_con_contrasena(self):
        contrasena = "Se-elimina-una-vez-1"
        token = self.cuenta_local(contrasena)
        for datos, esperado in [
            ({"contrasena": "incorrecta"}, 401),
            ({}, 400),
            ({"contrasena": contrasena}, 200),
        ]:
            respuesta = self.client.post("/perfil/eliminar", json=datos, headers=self.auth(token))
            self.assertEqual(respuesta.status_code, esperado, f"{datos} → {respuesta.status_code}")

        self.assertEqual(self.client.get("/perfil", headers=self.auth(token)).status_code, 401)
        self.assertEqual(self.client.post("/login", json={"correo": self.correo, "password": contrasena}).status_code, 401)
        # The email is free again for a new account.
        self.assertEqual(self.client.post("/registro", json={"nombre": "Alma Perfil", "correo": self.correo, "password": contrasena}).status_code, 201)

    def test_eliminar_cuenta_google(self):
        correo = "se.elimina@gmail.com"
        token = self.cuenta_google(correo, sub="555000111")
        perfil = self.client.get("/perfil", headers=self.auth(token)).json()
        self.assertTrue(perfil["vinculada"])
        self.assertTrue(perfil["creada_con_google"])

        nonce = self.challenge()
        otra = self.token(nonce, email="distinta@gmail.com", sub="555000111")
        self.assertEqual(self.client.post("/perfil/eliminar", json={"credential": otra}, headers=self.auth(token)).status_code, 409)

        correcto = self.token(nonce, email=correo, sub="555000111")
        respuesta = self.client.post("/perfil/eliminar", json={"credential": correcto}, headers=self.auth(token))
        self.assertEqual(respuesta.status_code, 200, respuesta.text)
        self.assertTrue(respuesta.json().get("eliminada"))

        self.assertEqual(self.client.get("/perfil", headers=self.auth(token)).status_code, 401)
        replay = self.token(nonce, email=correo, sub="555000111")
        nuevo_token = self.cuenta_google(correo, sub="555000111")
        self.assertEqual(self.client.post("/perfil/eliminar", json={"credential": replay}, headers=self.auth(nuevo_token)).status_code, 401)

    def test_eliminar_cuenta_google_requiere_origen_y_desafio(self):
        token = self.cuenta_google("origen@gmail.com", sub="777")
        nonce = self.challenge()
        credencial = self.token(nonce, email="origen@gmail.com", sub="777")
        ajeno = {"Authorization": "Bearer " + token, "Origin": "https://atacante.invalid"}
        self.assertEqual(self.client.post("/perfil/eliminar", json={"credential": credencial}, headers=ajeno).status_code, 403)
        sin_cookie = self.token(self.challenge(), email="origen@gmail.com", sub="777")
        headers = {**self.auth(token)}
        self.client.cookies.clear()
        respuesta = self.client.post("/perfil/eliminar", json={"credential": sin_cookie}, headers=headers)
        self.assertIn(respuesta.status_code, (401, 403), respuesta.text)

    def test_cuenta_local_vinculada_borra_tambien_identidad(self):
        # Linking admits only Google-managed email domains, so the local account uses Gmail here.
        correo = f"perfil.vinculada_{uuid.uuid4().hex[:8]}@gmail.com"
        contrasena = "Vinculada-siempre-22"
        token = self.cuenta_local(contrasena, correo=correo)
        nonce = self.challenge()
        vinculo = self.token(nonce, email=correo, sub="4444ok")
        respuesta = self.client.post("/auth/google/link",
                                     json={"credential": vinculo, "password": contrasena}, headers=self.auth(token))
        self.assertEqual(respuesta.status_code, 200, respuesta.text)
        self.assertTrue(self.client.get("/auth/google/link", headers=self.auth(token)).json()["linked"])
        self.assertEqual(self.client.post("/perfil/eliminar", json={"contrasena": contrasena}, headers=self.auth(token)).status_code, 200)

    def test_activar_google_no_configurado_rechaza(self):
        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": ""}):
            self.assertEqual(self.client.get("/auth/google/config").json()["enabled"], False)


if __name__ == "__main__":
    unittest.main()
