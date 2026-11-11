"""Integración en contenedor desechable: permisos, persistencia y concurrencia.

Opcional: PLAYWRIGHT_MODULE y NURA_WEB_URL para incluir el navegador con Vite activo.
No usa el .env para conectar ni escribe datos en bases existentes.
"""
import os
import socket
import subprocess
import sys
import time
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError
from urllib.request import urlopen

import psycopg
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.modules.autenticacion.database import connection
from app.modules.autenticacion.service import HASHER
from app.modules.comunidad import security, service, storage

ROOT = Path(__file__).resolve().parent
PAGE = "123456"
PASSWORD = "Clave-facebook-test-2026"


class FacebookPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.name = "nura-facebook-test-" + uuid.uuid4().hex[:10]
        subprocess.check_output(["docker", "run", "-d", "--name", cls.name,
                                 "-e", "POSTGRES_USER=admin", "-e", "POSTGRES_PASSWORD=prueba-desechable",
                                 "-p", "127.0.0.1::5432", "postgres:18.6"], text=True)
        cls.addClassCleanup(lambda: subprocess.run(["docker", "rm", "-f", "-v", cls.name], check=True, stdout=subprocess.DEVNULL))
        port = subprocess.check_output(["docker", "port", cls.name, "5432/tcp"], text=True).strip().rsplit(":", 1)[1]
        cls.config = dict(host="127.0.0.1", port=port, user="admin", password="prueba-desechable")
        # Esperar el servidor definitivo, no el arranque temporal del entrypoint.
        for attempt in range(60):
            try:
                with psycopg.connect(dbname="postgres", **cls.config, connect_timeout=1, autocommit=True) as conn:
                    conn.execute("CREATE DATABASE nura_auth_test_facebook")
                break
            except psycopg.OperationalError:
                if attempt == 59:
                    raise
                time.sleep(0.5)
        cls.env = patch.dict(os.environ, AUTH_MODE="postgres", DB_HOST="127.0.0.1", DB_PORT=port,
                             DB_USER="admin", DB_PASSWORD="prueba-desechable", DB_NAME="nura_auth_test_facebook",
                             FACEBOOK_PAGE_ID=PAGE, FACEBOOK_PAGE_ACCESS_TOKEN="token-sintetico-solo-pruebas", FACEBOOK_APP_SECRET="")
        cls.env.start()
        cls.addClassCleanup(cls.env.stop)
        with connection() as conn:
            base = (ROOT.parent / "docker-init/01-auth_db.sql").read_text(encoding="utf-8")
            conn.execute("\n".join(line for line in base.splitlines() if not line.lstrip().startswith("\\") and "COPY " not in line))
            for name in ("002_google_signin.sql", "003_perfil_usuario.sql", "004_especialistas_admin.sql",
                         "005_talleres.sql", "006_talleres_recursos.sql", "007_talleres_ediciones.sql",
                         "011_resenas_inicio.sql", "011_talleres_solicitudes.sql", "012_talleres_fichas.sql",
                         "013_talleres_comentarios.sql", "014_talleres_orden.sql", "015_talleres_palabras_clave.sql",
                         "008_comunidad_facebook.sql"):
                conn.execute((ROOT / "migrations" / name).read_text(encoding="utf-8"))
            conn.execute("INSERT INTO public.admins (id_admin, nombre, correo, contrasena) VALUES (77, %s, %s, %s)",
                         ("Administración prueba", "admin@nura-demo.com", HASHER.hash(PASSWORD)))
        with TestClient(app) as client:
            response = client.post("/registro", json={"nombre": "Paciente prueba", "correo": "paciente@nura-demo.com", "password": PASSWORD})
            if response.status_code != 201:
                raise AssertionError("No se pudo preparar la paciente sintética")
            admin = client.post("/login", json={"correo": "admin@nura-demo.com", "password": PASSWORD})
            patient = client.post("/login", json={"correo": "paciente@nura-demo.com", "password": PASSWORD})
            cls.admin = {"Authorization": "Bearer " + admin.json()["access_token"]}
            cls.patient = {"Authorization": "Bearer " + patient.json()["access_token"]}

    def setUp(self):
        security._buckets.clear()
        service._cache.clear()
        with connection() as conn:
            conn.execute("DELETE FROM public.facebook_fijada_evento")
            conn.execute("DELETE FROM public.facebook_fijada")
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def pin(self, number, pinned=True):
        return storage.set_pin(PAGE, f"{PAGE}_{number}", 77, pinned)

    def test_real_admin_permission_and_patient_denial(self):
        self.assertEqual(self.client.get("/api/facebook/pins").status_code, 401)
        self.assertEqual(self.client.post(f"/api/facebook/pins/{PAGE}_1", headers=self.patient).status_code, 401)
        self.assertEqual(self.client.get("/api/facebook/pins", headers=self.admin).json(), [])
        with patch.object(service, "_detail", return_value=object()):
            self.assertEqual(self.client.post(f"/api/facebook/pins/{PAGE}_1", headers=self.admin).status_code, 200)
        self.assertEqual(storage.list_pins(PAGE), [{"post_id": f"{PAGE}_1", "posicion": 1}])

    def test_unified_admin_login_keeps_admin_role(self):
        response = self.client.post("/login", json={"correo": "admin@nura-demo.com", "password": PASSWORD})
        self.assertEqual(response.status_code, 200)
        profile = self.client.get("/perfil", headers={"Authorization": "Bearer " + response.json()["access_token"]})
        self.assertEqual(profile.json()["rol"], "Admin")

    def test_reviews_coexist_with_facebook(self):
        text = "Reseña sintética para verificar la integración de Comunidad."
        self.assertEqual(self.client.post("/resenas", json={"tema": "Experiencia general", "estrellas": 5,
                                                          "comentario": text}).status_code, 201)
        pending = self.client.get("/admin/resenas", headers=self.admin)
        self.assertEqual(pending.status_code, 200)
        review = next(row for row in pending.json() if row["comentario"] == text)
        self.assertEqual(self.client.patch(f'/admin/resenas/{review["id"]}', headers=self.admin,
                                          json={"estado": "aprobada"}).status_code, 200)
        self.assertTrue(any(row["id"] == review["id"] for row in self.client.get("/resenas").json()))
        self.assertEqual(self.client.get("/api/facebook/pins", headers=self.admin).status_code, 200)

    def test_persists_across_connections_and_logs_only_changes(self):
        self.pin(1)
        self.pin(1)
        self.assertEqual(len(storage.list_pins(PAGE)), 1)
        with connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM public.facebook_fijada_evento").fetchone()["n"], 1)
        self.pin(1, False)
        self.pin(1, False)
        with connection() as conn:
            events = conn.execute("SELECT accion FROM public.facebook_fijada_evento ORDER BY id").fetchall()
        self.assertEqual([e["accion"] for e in events], ["fijar", "desfijar"])

    def test_concurrent_distinct_writes_never_exceed_three(self):
        def write(number):
            try:
                self.pin(number)
                return 200
            except HTTPException as error:
                return error.status_code
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(write, range(1, 9)))
        self.assertEqual(results.count(200), 3)
        self.assertEqual(results.count(409), 5)
        self.assertEqual(len(storage.list_pins(PAGE)), 3)

    def test_concurrent_retries_make_one_pin_and_one_event(self):
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(lambda _: self.pin(1), range(8)))
        self.assertEqual(len(storage.list_pins(PAGE)), 1)
        with connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM public.facebook_fijada_evento").fetchone()["n"], 1)

    def test_reuses_available_slot_without_reordering_existing_pins(self):
        for i in range(1, 4):
            self.pin(i)
        self.pin(2, False)
        self.pin(4)
        self.assertEqual([p["post_id"] for p in storage.list_pins(PAGE)], [f"{PAGE}_{i}" for i in (1, 4, 3)])

    def test_database_constraints_reject_fourth_position_and_foreign_page(self):
        for position, post_id in ((4, f"{PAGE}_1"), (1, "999_1")):
            with self.subTest(position=position), self.assertRaises(psycopg.errors.CheckViolation):
                with connection() as conn:
                    conn.execute("INSERT INTO public.facebook_fijada (page_id, posicion, post_id) VALUES (%s, %s, %s)",
                                 (PAGE, position, post_id))

    def test_page_selections_are_isolated(self):
        self.pin(1)
        storage.set_pin("999", "999_1", 77, True)
        self.assertEqual(len(storage.list_pins(PAGE)), 1)
        self.assertEqual(storage.list_pins("999")[0]["post_id"], "999_1")

    def test_migration_is_repeatable_without_losing_selection(self):
        self.pin(1)
        with connection() as conn:
            conn.execute((ROOT / "migrations/008_comunidad_facebook.sql").read_text(encoding="utf-8"))
        self.assertEqual(len(storage.list_pins(PAGE)), 1)

    def test_fresh_install_matches_migration(self):
        with psycopg.connect(dbname="postgres", **self.config, autocommit=True) as conn:
            conn.execute("CREATE DATABASE nura_auth_test_facebook_fresh")
        schema = (ROOT.parent / "docker-init/14-comunidad-facebook.sql").read_text(encoding="utf-8")
        with psycopg.connect(dbname="nura_auth_test_facebook_fresh", **self.config) as conn:
            conn.execute("\n".join(line for line in schema.splitlines() if not line.startswith("\\connect")))
            fresh = conn.execute("SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint "
                                 "WHERE conrelid IN ('public.facebook_fijada'::regclass, 'public.facebook_fijada_evento'::regclass) "
                                 "ORDER BY conname").fetchall()
        with connection() as conn:
            migrated = conn.execute("SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint "
                                    "WHERE conrelid IN ('public.facebook_fijada'::regclass, 'public.facebook_fijada_evento'::regclass) "
                                    "ORDER BY conname").fetchall()
        self.assertEqual(fresh, [(r["conname"], r["definition"]) for r in migrated])

    def test_unpin_route_survives_missing_meta_token(self):
        self.pin(1)
        with patch.dict(os.environ, FACEBOOK_PAGE_ACCESS_TOKEN=""):
            response = self.client.delete(f"/api/facebook/pins/{PAGE}_1", headers=self.admin)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    def test_browser(self):
        if not os.getenv("PLAYWRIGHT_MODULE") or not os.getenv("NURA_WEB_URL"):
            self.skipTest("Navegador opcional: configurar PLAYWRIGHT_MODULE y NURA_WEB_URL con Vite activo")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        env = {**os.environ, "NURA_TEST_PORT": str(port), "JWT_SECRET": "clave-sintetica-navegador-facebook-2026",
               "FRONTEND_ORIGIN": os.environ["NURA_WEB_URL"], "GOOGLE_CLIENT_ID": "", "DRIVE_MODE": "mock"}
        # Vite debe apuntar a este servidor mediante NURA_BROWSER_API_PORT fijo; ver docs.
        if os.getenv("NURA_BROWSER_API_PORT"):
            port = int(os.environ["NURA_BROWSER_API_PORT"])
            env["NURA_TEST_PORT"] = str(port)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", port))  # No conectar por error a un servidor ajeno.
        server = subprocess.Popen([sys.executable, "facebook_browser_fixture.py"], cwd=ROOT,
                                  env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for attempt in range(60):
                if server.poll() is not None:
                    raise RuntimeError("El servidor de prueba no pudo arrancar; no se consulta otra API.")
                try:
                    with urlopen(f"http://localhost:{port}/health", timeout=1) as response:
                        if response.status == 200:
                            break
                except (URLError, OSError):
                    if attempt == 59:
                        raise
                    time.sleep(0.2)
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/facebook.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_ADMIN_EMAIL": "admin@nura-demo.com"},
                                    timeout=180)
            self.assertEqual(result.returncode, 0)
        finally:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait(timeout=10)

    def test_talleres_regression(self):
        result = subprocess.run([sys.executable, "taller_smoke_test.py"], cwd=ROOT, env=os.environ.copy(), timeout=120,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_diary_regression(self):
        result = subprocess.run([sys.executable, "diary_smoke_test.py"], cwd=ROOT, env=os.environ.copy(), timeout=120,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
