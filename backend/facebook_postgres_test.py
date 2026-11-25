"""Integración en contenedor desechable: permisos, persistencia y concurrencia.

Opcional: PLAYWRIGHT_MODULE y NURA_WEB_URL para incluir el navegador con Vite activo.
No usa el .env para conectar ni escribe datos en bases existentes.
Alternativa sin Docker: NURA_TEST_POSTGRES_BIN apunta a binarios de PostgreSQL;
crea y elimina su propio clúster temporal, sin usar el servicio local.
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
        if os.getenv("NURA_TEST_POSTGRES_BIN"):
            from test_postgres_cluster import isolated_postgres
            cluster = isolated_postgres()
            cls.config = cluster.__enter__()
            cls.addClassCleanup(lambda: cluster.__exit__(None, None, None))
            port = cls.config["port"]
        else:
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
                         "008_comunidad_facebook.sql", "016_comunidad_foro.sql", "017_foro_moderacion.sql",
                         "016_integrar_postulaciones.sql", "017_actividades_tipo_cupos.sql", "018_actividades_costo_acceso.sql",
                         "019_actividades_reserva_pago.sql", "020_actividades_comprobantes.sql",
                          "021_taller_dossier.sql", "022_foro_revision_previa.sql", "023_foro_motivo_opcional.sql", "024_foro_etiquetas.sql",
                          "022_recordatorios_gmail.sql", "023_recuperacion_contrasena.sql", "025_actividades_fechas_pago.sql",
                          "026_calendario_personal.sql", "028_calendario_google.sql", "029_auth_session.sql"):
                conn.execute((ROOT / "migrations" / name).read_text(encoding="utf-8"))
            conn.execute("INSERT INTO public.admins (id_admin, nombre, correo, contrasena) VALUES (77, %s, %s, %s)",
                         ("Administración prueba", "admin@nura-demo.com", HASHER.hash(PASSWORD)))
            for email, role, active in (("nutri@nura-demo.com", "Nutrióloga", True),
                                        ("psico@nura-demo.com", "Psicóloga", True),
                                        ("inactiva@nura-demo.com", "Nutrióloga", False)):
                uid = conn.execute("INSERT INTO public.usuario (nombre, correo, contrasena, tipo) VALUES (%s, %s, %s, %s) RETURNING id_usuario",
                                   ("Especialista prueba", email, HASHER.hash(PASSWORD), role)).fetchone()["id_usuario"]
                conn.execute("INSERT INTO public.especialistas (id_usuario, cedula_profesional, estado) VALUES (%s, %s, %s)",
                             (uid, "TEST-" + str(uid), active))
        with TestClient(app) as client:
            response = client.post("/registro", json={"nombre": "Paciente prueba", "correo": "paciente@nura-demo.com", "password": PASSWORD})
            if response.status_code != 201:
                raise AssertionError("No se pudo preparar la paciente sintética")
            admin = client.post("/login", json={"correo": "admin@nura-demo.com", "password": PASSWORD})
            patient = client.post("/login", json={"correo": "paciente@nura-demo.com", "password": PASSWORD})
            cls.admin = {"Authorization": "Bearer " + admin.json()["access_token"]}
            cls.patient = {"Authorization": "Bearer " + patient.json()["access_token"]}
            cls.nutri = {"Authorization": "Bearer " + client.post("/login", json={"correo": "nutri@nura-demo.com", "password": PASSWORD}).json()["access_token"]}
            cls.psico = {"Authorization": "Bearer " + client.post("/login", json={"correo": "psico@nura-demo.com", "password": PASSWORD}).json()["access_token"]}
            client.post("/registro", json={"nombre": "Paciente prueba", "correo": "otra@nura-demo.com", "password": PASSWORD})
            cls.other = {"Authorization": "Bearer " + client.post("/login", json={"correo": "otra@nura-demo.com", "password": PASSWORD}).json()["access_token"]}

    def setUp(self):
        security._buckets.clear()
        service._cache.clear()
        with connection() as conn:
            conn.execute("DELETE FROM public.facebook_fijada_evento")
            conn.execute("DELETE FROM public.facebook_fijada")
            conn.execute("DELETE FROM public.foro_publicacion")
            conn.execute("DELETE FROM public.foro_moderacion_evento")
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
            conn.execute((ROOT / "migrations/016_comunidad_foro.sql").read_text(encoding="utf-8"))
        self.assertEqual(len(storage.list_pins(PAGE)), 1)

    def test_fresh_install_matches_migration(self):
        with psycopg.connect(dbname="postgres", **self.config, autocommit=True) as conn:
            conn.execute("CREATE DATABASE nura_auth_test_facebook_fresh")
        schema = (ROOT.parent / "docker-init/14-comunidad-facebook.sql").read_text(encoding="utf-8")
        # El bootstrap de Foro necesita usuario, creado por el esquema base.
        base = (ROOT.parent / "docker-init/01-auth_db.sql").read_text(encoding="utf-8")
        schema = "\n".join(line for line in base.splitlines() if not line.lstrip().startswith("\\") and "COPY " not in line) + "\n" + schema
        schema += "\n" + (ROOT.parent / "docker-init/19-comunidad-foro.sql").read_text(encoding="utf-8")
        schema += "\n" + (ROOT.parent / "docker-init/20-foro-moderacion.sql").read_text(encoding="utf-8")
        schema += "\n" + (ROOT.parent / "docker-init/24-foro-revision-previa.sql").read_text(encoding="utf-8")
        schema += "\n" + (ROOT.parent / "docker-init/25-foro-motivo-opcional.sql").read_text(encoding="utf-8")
        schema += "\n" + (ROOT.parent / "docker-init/26-foro-etiquetas.sql").read_text(encoding="utf-8")
        with psycopg.connect(dbname="nura_auth_test_facebook_fresh", **self.config) as conn:
            conn.execute("\n".join(line for line in schema.splitlines() if not line.startswith("\\connect")))
            # pg_dump base deja search_path vacío; comparar ambas definiciones bajo
            # el mismo contexto, sin diferencias meramente de calificación public.
            conn.execute("SET search_path = public")
            fresh = conn.execute("SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint "
                                 "WHERE conrelid IN ('public.facebook_fijada'::regclass, 'public.facebook_fijada_evento'::regclass, "
                                 "'public.foro_publicacion'::regclass, 'public.foro_comentario'::regclass, 'public.foro_apoyo'::regclass, "
                                   "'public.foro_reporte'::regclass, 'public.foro_moderacion_evento'::regclass, 'public.foro_notificacion'::regclass, 'public.foro_etiqueta'::regclass) "
                                 "ORDER BY conname").fetchall()
        with connection() as conn:
            conn.execute("SET search_path = public")
            migrated = conn.execute("SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint "
                                    "WHERE conrelid IN ('public.facebook_fijada'::regclass, 'public.facebook_fijada_evento'::regclass, "
                                    "'public.foro_publicacion'::regclass, 'public.foro_comentario'::regclass, 'public.foro_apoyo'::regclass, "
                                     "'public.foro_reporte'::regclass, 'public.foro_moderacion_evento'::regclass, 'public.foro_notificacion'::regclass, 'public.foro_etiqueta'::regclass) "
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
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/moderacion.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_NUTRI_EMAIL": "nutri@nura-demo.com"}, timeout=180)
            self.assertEqual(result.returncode, 0)
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/foro.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_NUTRI_EMAIL": "nutri@nura-demo.com"}, timeout=180)
            self.assertEqual(result.returncode, 0)
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/revision.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_NUTRI_EMAIL": "nutri@nura-demo.com"}, timeout=180)
            self.assertEqual(result.returncode, 0)
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/apariencia.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_NUTRI_EMAIL": "nutri@nura-demo.com",
                                         "NURA_TEST_ADMIN_EMAIL": "admin@nura-demo.com"}, timeout=180)
            self.assertEqual(result.returncode, 0)
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/etiquetas.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_NUTRI_EMAIL": "nutri@nura-demo.com"}, timeout=180)
            self.assertEqual(result.returncode, 0)
            result = subprocess.run(["node", str(ROOT.parent / "frontend/tests/contraste.browser.cjs")],
                                    env={**env, "NURA_API_URL": f"http://localhost:{port}",
                                         "NURA_TEST_PATIENT_EMAIL": "paciente@nura-demo.com",
                                         "NURA_TEST_PASSWORD": PASSWORD, "NURA_TEST_NUTRI_EMAIL": "nutri@nura-demo.com"}, timeout=180)
            self.assertEqual(result.returncode, 0)
        finally:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait(timeout=10)

    def test_talleres_regression(self):
        # Esta suite comprueba tanto la vinculación exigida como el fallback sin Google;
        # no depender de que el .env privado del equipo tenga un cliente configurado.
        env = {**os.environ, "GOOGLE_CLIENT_ID": "cliente-sintetico.apps.googleusercontent.com", "DRIVE_MODE": "mock"}
        result = subprocess.run([sys.executable, "taller_smoke_test.py"], cwd=ROOT, env=env, timeout=480,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_actividades_payments_regression(self):
        result = subprocess.run([sys.executable, "actividades_smoke_test.py"], cwd=ROOT, env=os.environ.copy(), timeout=120,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def publish_forum(self, headers=None, text="Publicación sintética del Foro."):
        # Fixture de contenido previamente visible para regresiones del contrato anterior.
        # Las pruebas review_* crean pendientes por HTTP sin usar este helper.
        response = self.client.post("/api/foro/publicaciones", headers=headers or self.patient,
                                    json={"texto": text, "etiqueta": "Reflexión"})
        self.assertEqual(response.status_code, 201, response.text)
        row = response.json()
        with connection() as conn:
            conn.execute("UPDATE public.foro_publicacion SET estado = 'Visible' WHERE id = %s", (row["id"],))
        return {**row, "estado": "Visible"}

    def test_nutritionist_pins_with_distinct_audit_identity(self):
        with patch.object(service, "_detail", return_value=object()):
            self.assertEqual(self.client.post(f"/api/facebook/pins/{PAGE}_1", headers=self.nutri).status_code, 200)
        self.assertEqual(self.client.get("/api/facebook/pins", headers=self.nutri).status_code, 200)
        with connection() as conn:
            row = conn.execute("SELECT admin_id, actor_id, actor_rol FROM public.facebook_fijada_evento").fetchone()
        self.assertIsNone(row["admin_id"])
        self.assertEqual(row["actor_rol"], "Nutrióloga")
        self.assertGreater(row["actor_id"], 0)
        self.assertEqual(self.client.delete(f"/api/facebook/pins/{PAGE}_1", headers=self.admin).status_code, 200)
        with connection() as conn:
            row = conn.execute("SELECT admin_id, actor_id, actor_rol FROM public.facebook_fijada_evento ORDER BY id DESC LIMIT 1").fetchone()
        self.assertEqual(row, {"admin_id": 77, "actor_id": 77, "actor_rol": "Admin"})

    def test_psychologist_and_inactive_nutritionist_cannot_pin(self):
        for method in ("GET", "POST", "DELETE"):
            path = "/api/facebook/pins" + (f"/{PAGE}_1" if method != "GET" else "")
            self.assertEqual(self.client.request(method, path, headers=self.psico).status_code, 401)
        with connection() as conn:
            conn.execute("UPDATE public.especialistas SET estado = false WHERE id_usuario = (SELECT id_usuario FROM public.usuario WHERE correo = 'nutri@nura-demo.com')")
        try:
            self.assertEqual(self.client.get("/api/facebook/pins", headers=self.nutri).status_code, 403)
            self.assertEqual(self.client.get("/api/foro/publicaciones", headers=self.nutri).status_code, 403)
        finally:
            with connection() as conn:
                conn.execute("UPDATE public.especialistas SET estado = true WHERE id_usuario = (SELECT id_usuario FROM public.usuario WHERE correo = 'nutri@nura-demo.com')")

    def test_forum_requires_session_and_never_exposes_profile_data(self):
        self.assertEqual(self.client.get("/api/foro/publicaciones").status_code, 401)
        self.assertEqual(self.client.get("/api/foro/publicaciones", headers=self.admin).status_code, 403)
        post = self.publish_forum()
        response = self.client.get("/api/foro/publicaciones", headers=self.other)
        self.assertEqual(response.headers["cache-control"], "no-store")
        row = response.json()["publicaciones"][0]
        self.assertEqual(row["id"], post["id"])
        self.assertFalse(row["propia"])
        self.assertEqual(set(row), {"id", "autor", "texto", "creada_en", "actualizada_en", "etiqueta", "propia", "apoyos", "apoyado", "total_comentarios", "estado"})
        self.assertNotIn("correo", response.text)
        self.assertNotIn("id_usuario", response.text)

    def test_forum_edit_checks_id_not_shared_name(self):
        post = self.publish_forum()
        path = f"/api/foro/publicaciones/{post['id']}"
        data = {"texto": "Texto editado por su autor.", "etiqueta": "Busca apoyo"}
        self.assertEqual(self.client.patch(path, headers=self.other, json=data).status_code, 403)
        self.assertEqual(self.client.patch(path, headers=self.nutri, json=data).status_code, 403)
        self.assertEqual(self.client.patch(path, headers=self.patient, json=data).json()["texto"], data["texto"])
        data["id_usuario"] = 77
        self.assertEqual(self.client.patch(path, headers=self.patient, json=data).status_code, 422)

    def test_forum_comments_support_and_new_session_persist(self):
        post = self.publish_forum()
        path = f"/api/foro/publicaciones/{post['id']}"
        for headers in (self.patient, self.nutri, self.psico):
            response = self.client.post(path + "/comentarios", headers=headers, json={"texto": "Comentario sintético."})
            self.assertEqual(response.status_code, 201)
            self.assertEqual(response.json()["estado"], "Pendiente")
            self.assertEqual(self.moderation("comentario", response.json()["id"], "aprobar").status_code, 200)
            for _ in range(2):
                self.assertEqual(self.client.post(path + "/apoyo", headers=headers).status_code, 200)
        login = self.client.post("/login", json={"correo": "paciente@nura-demo.com", "password": PASSWORD})
        headers = {"Authorization": "Bearer " + login.json()["access_token"]}
        row = self.client.get("/api/foro/publicaciones", headers=headers).json()["publicaciones"][0]
        self.assertEqual((row["apoyos"], row["total_comentarios"], row["apoyado"]), (3, 3, True))
        self.assertEqual(len(self.client.get(path + "/comentarios", headers=headers).json()["comentarios"]), 3)
        for _ in range(2):
            result = self.client.delete(path + "/apoyo", headers=headers)
            self.assertEqual(result.json()["apoyos"], 2)
        result = subprocess.run([sys.executable, "-c", "from app.modules.comunidad.forum_storage import list_posts; p=list_posts(" +
                                 "1)[\"publicaciones\"]; assert len(p)==1; assert p[0][\"total_comentarios\"]==3; print('persistencia proceso nuevo OK')"],
                                env=os.environ.copy(), cwd=ROOT, capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_forum_concurrent_support_is_unique(self):
        post = self.publish_forum()
        from app.modules.comunidad import forum_storage
        with connection() as conn:
            uid = conn.execute("SELECT id_usuario FROM public.usuario WHERE correo = 'paciente@nura-demo.com'").fetchone()["id_usuario"]
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(lambda _: forum_storage.set_support(uid, post["id"], True), range(8)))
        row = self.client.get("/api/foro/publicaciones", headers=self.patient).json()["publicaciones"][0]
        self.assertEqual(row["apoyos"], 1)

    def test_forum_paginates_posts_and_comments_without_duplicates(self):
        posts = [self.publish_forum(text=f"Texto sintético {i}.") for i in range(5)]
        first = self.client.get("/api/foro/publicaciones?limite=3", headers=self.patient).json()
        second = self.client.get(f"/api/foro/publicaciones?limite=3&antes={first['siguiente']}", headers=self.patient).json()
        self.assertEqual([p["id"] for p in first["publicaciones"] + second["publicaciones"]], [p["id"] for p in reversed(posts)])
        self.assertIsNone(second["siguiente"])
        path = f"/api/foro/publicaciones/{posts[0]['id']}/comentarios"
        for i in range(4):
            self.assertEqual(self.client.post(path, headers=self.patient, json={"texto": f"Comentario {i}."}).status_code, 201)
        response = self.client.get(path + "?limite=2", headers=self.patient)
        self.assertEqual(response.status_code, 200, response.text)
        first = response.json()
        second = self.client.get(path + f"?limite=2&despues={first['siguiente']}", headers=self.patient).json()
        ids = [c["id"] for c in first["comentarios"] + second["comentarios"]]
        self.assertEqual(len(set(ids)), 4)
        self.assertEqual(ids, sorted(ids))
        self.assertIsNone(second["siguiente"])

    def test_forum_validates_text_labels_and_missing_posts(self):
        for data in ({"texto": "  ", "etiqueta": "Reflexión"}, {"texto": "x" * 1201, "etiqueta": "Reflexión"},
                     {"texto": "Texto válido", "etiqueta": "inventada"}, {"texto": "Texto válido", "etiqueta": "Reflexión", "autor": "Otra persona"}):
            self.assertEqual(self.client.post("/api/foro/publicaciones", headers=self.patient, json=data).status_code, 422)
        for path in ("?limite=51", "?antes=-1", "?limite=0"):
            self.assertEqual(self.client.get("/api/foro/publicaciones" + path, headers=self.patient).status_code, 422)
        for suffix in ("/comentarios", "/apoyo"):
            self.assertEqual(self.client.post("/api/foro/publicaciones/9999999" + suffix, headers=self.patient,
                                              json={"texto": "Texto válido"}).status_code, 404)
        post = self.publish_forum()
        for text in (" ", "x" * 601):
            self.assertEqual(self.client.post(f"/api/foro/publicaciones/{post['id']}/comentarios", headers=self.patient,
                                              json={"texto": text}).status_code, 422)

    def test_forum_uses_pseudonym_and_can_survive_migration_repeat(self):
        with connection() as conn:
            conn.execute("UPDATE public.usuario SET pseudonimo = 'Alias sintético', usar_pseudonimo = true WHERE correo = 'paciente@nura-demo.com'")
        try:
            post = self.publish_forum()
            self.assertEqual(post["autor"], "Alias sintético")
            self.pin(1)
            with connection() as conn:
                conn.execute((ROOT / "migrations/016_comunidad_foro.sql").read_text(encoding="utf-8"))
            row = self.client.get("/api/foro/publicaciones", headers=self.other).json()["publicaciones"][0]
            self.assertEqual(row["id"], post["id"])
            self.assertEqual(len(storage.list_pins(PAGE)), 1)
        finally:
            with connection() as conn:
                conn.execute("UPDATE public.usuario SET pseudonimo = null WHERE correo = 'paciente@nura-demo.com'")

    def test_forum_db_failure_does_not_fall_back_to_examples(self):
        with patch.dict(os.environ, DB_NAME="nura_auth_test_missing_database"):
            response = self.client.get("/api/foro/publicaciones", headers=self.patient)
        self.assertEqual(response.status_code, 503)

    def moderation(self, kind, content_id, action, version=None, headers=None):
        path = f"/api/foro/moderacion/{kind}/{content_id}"
        if version is None:
            detail = self.client.get(path, headers=self.nutri)
            self.assertEqual(detail.status_code, 200, detail.text)
            version = detail.json()["version"]
        return self.client.post(path, headers=headers or self.nutri,
                                json={"accion": action, "motivo": "Decisión sintética de prueba.", "version": version})

    def report_forum(self, kind, content_id, headers=None, **extra):
        return self.client.post(f"/api/foro/reportes/{kind}/{content_id}", headers=headers or self.patient,
                                json={"motivo": "Contenido inapropiado", **extra})

    def comment_forum(self, post_id):
        response = self.client.post(f"/api/foro/publicaciones/{post_id}/comentarios", headers=self.other,
                                    json={"texto": "Comentario sintético para revisión."})
        self.assertEqual(response.status_code, 201, response.text)
        row = response.json()
        with connection() as conn:
            conn.execute("UPDATE public.foro_comentario SET estado = 'Visible' WHERE id = %s", (row["id"],))
        return {**row, "estado": "Visible"}

    def test_moderation_denies_anonymous_patient_psychologist_and_admin(self):
        post = self.publish_forum()
        for headers in ({}, self.patient, self.psico, self.admin):
            expected = 401 if not headers else 403
            for path in ("/resumen", "/reportes", "/contenidos?estado=Oculto", f"/publicacion/{post['id']}"):
                self.assertEqual(self.client.get("/api/foro/moderacion" + path, headers=headers).status_code, expected)
            self.assertEqual(self.moderation("publicacion", post["id"], "ocultar", version=0, headers=headers or {"Authorization": "Bearer invalido"}).status_code, expected)
        self.assertEqual(self.client.get("/api/foro/moderacion/reportes", headers=self.nutri).status_code, 200)

    def test_reports_are_private_deduplicated_and_do_not_auto_hide(self):
        post = self.publish_forum()
        for _ in range(2):
            receipt = self.report_forum("publicacion", post["id"])
            self.assertEqual(receipt.status_code, 200)
            self.assertEqual(set(receipt.json()), {"mensaje"})
        self.assertEqual(self.report_forum("publicacion", post["id"], headers=self.other).status_code, 200)
        rows = self.client.get("/api/foro/publicaciones", headers=self.patient).json()["publicaciones"]
        self.assertEqual(len(rows), 1)
        queue = self.client.get("/api/foro/moderacion/reportes", headers=self.nutri)
        self.assertEqual(len(queue.json()["reportes"]), 2)
        self.assertEqual(queue.json()["reportes"][0]["contenido"]["total_reportes"], 2)
        for private in ("reportante_id", "id_usuario", "correo", "paciente@nura-demo.com", "otra@nura-demo.com"):
            self.assertNotIn(private, queue.text)
        self.assertEqual(self.client.get("/api/foro/moderacion/resumen", headers=self.nutri).json()["pendientes"], 1)

    def test_hidden_post_blocks_all_alternate_forum_routes(self):
        post = self.publish_forum()
        comment = self.comment_forum(post["id"])
        self.report_forum("publicacion", post["id"])
        decision = self.moderation("publicacion", post["id"], "ocultar")
        self.assertEqual(decision.status_code, 200, decision.text)
        self.assertEqual(self.client.get("/api/foro/publicaciones", headers=self.patient).json()["publicaciones"], [])
        for headers in (self.patient, self.other, self.nutri):
            path = f"/api/foro/publicaciones/{post['id']}"
            calls = (("GET", path + "/comentarios", None), ("POST", path + "/comentarios", {"texto": "No debe guardarse"}),
                     ("POST", path + "/apoyo", None), ("DELETE", path + "/apoyo", None),
                     ("PATCH", path, {"texto": "No reabrir editando", "etiqueta": "Reflexión"}))
            for method, url, body in calls:
                self.assertEqual(self.client.request(method, url, headers=headers, json=body).status_code, 404)
            self.assertEqual(self.report_forum("publicacion", post["id"], headers=headers).status_code, 404)
            self.assertEqual(self.report_forum("comentario", comment["id"], headers=headers).status_code, 404)
        self.assertEqual(self.client.get("/api/foro/moderacion/resumen", headers=self.nutri).json()["pendientes"], 0)
        self.assertEqual(self.client.get("/api/foro/moderacion/contenidos?estado=Oculto", headers=self.nutri).json()["contenidos"][0]["id"], post["id"])

    def test_hidden_comments_and_parent_restore_do_not_bypass_individual_decisions(self):
        post = self.publish_forum()
        comment = self.comment_forum(post["id"])
        self.report_forum("comentario", comment["id"])
        self.assertEqual(self.moderation("comentario", comment["id"], "ocultar").status_code, 200)
        self.assertEqual(self.report_forum("comentario", comment["id"]).status_code, 404)
        self.moderation("publicacion", post["id"], "ocultar")
        self.moderation("publicacion", post["id"], "restaurar")
        path = f"/api/foro/publicaciones/{post['id']}/comentarios"
        self.assertEqual(self.client.get(path, headers=self.patient).json()["comentarios"], [])
        self.assertEqual(self.client.get("/api/foro/publicaciones", headers=self.patient).json()["publicaciones"][0]["total_comentarios"], 0)
        self.assertEqual(self.moderation("comentario", comment["id"], "restaurar").status_code, 200)
        self.assertEqual(len(self.client.get(path, headers=self.patient).json()["comentarios"]), 1)

    def test_keep_closes_reports_retire_is_logical_and_audit_persists(self):
        post = self.publish_forum()
        self.report_forum("publicacion", post["id"])
        self.report_forum("publicacion", post["id"], headers=self.other)
        result = self.moderation("publicacion", post["id"], "mantener")
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["estado"], "Visible")
        self.assertEqual(self.client.get("/api/foro/moderacion/reportes", headers=self.nutri).json()["reportes"], [])
        self.assertEqual(self.moderation("publicacion", post["id"], "retirar").status_code, 200)
        self.assertEqual(self.client.get("/api/foro/publicaciones", headers=self.patient).json()["publicaciones"], [])
        with connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM public.foro_publicacion").fetchone()["n"], 1)
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM public.foro_reporte WHERE estado='Resuelto'").fetchone()["n"], 2)
            events = conn.execute("SELECT accion, motivo, moderadora_id FROM public.foro_moderacion_evento ORDER BY id").fetchall()
            self.assertEqual([row["accion"] for row in events], ["mantener", "retirar"])
            self.assertTrue(all(row["moderadora_id"] and row["motivo"] for row in events))
            conn.execute((ROOT / "migrations/017_foro_moderacion.sql").read_text(encoding="utf-8"))
        self.assertEqual(self.client.get("/api/foro/moderacion/contenidos?estado=Retirado", headers=self.nutri).json()["contenidos"][0]["id"], post["id"])
        self.assertEqual(self.moderation("publicacion", post["id"], "restaurar").status_code, 200)

    def test_edited_report_preserves_snapshot_and_rejects_stale_decision(self):
        post = self.publish_forum()
        self.report_forum("publicacion", post["id"])
        self.client.patch(f"/api/foro/publicaciones/{post['id']}", headers=self.patient,
                          json={"texto": "Contenido editado después del reporte.", "etiqueta": "Reflexión"})
        queue = self.client.get("/api/foro/moderacion/reportes", headers=self.nutri).json()["reportes"][0]
        self.assertEqual(queue["texto_reportado"], post["texto"])
        self.assertNotEqual(queue["contenido"]["texto"], post["texto"])
        self.assertEqual(self.moderation("publicacion", post["id"], "rechazar", version=0).status_code, 409)
        self.assertEqual(self.moderation("publicacion", post["id"], "rechazar").status_code, 200)

    def test_report_validation_and_moderation_reason_required(self):
        post = self.publish_forum()
        for extra in ({"motivo": "inventado"}, {"motivo": "Otro"}, {"detalle": "x" * 501}, {"reportante_id": 77}):
            self.assertEqual(self.report_forum("publicacion", post["id"], **extra).status_code, 422)
        for data in ({"accion": "ocultar", "version": 0, "motivo": " "}, {"accion": "borrar", "version": 0, "motivo": "Motivo"},
                     {"accion": "ocultar", "version": -1, "motivo": "Motivo"}, {"accion": "ocultar", "version": 0, "motivo": "Motivo", "moderadora_id": 77}):
            self.assertEqual(self.client.post(f"/api/foro/moderacion/publicacion/{post['id']}", headers=self.nutri, json=data).status_code, 422)
        self.assertEqual(self.client.post("/api/foro/reportes/otro/1", headers=self.patient, json={"motivo": "Otro", "detalle": "Motivo"}).status_code, 422)
        self.assertEqual(self.report_forum("publicacion", 9999999).status_code, 404)

    def test_inactive_nutritionist_cannot_moderate_with_previously_valid_session(self):
        with connection() as conn:
            conn.execute("UPDATE public.especialistas SET estado=false WHERE id_usuario=(SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com')")
        try:
            self.assertEqual(self.client.get("/api/foro/moderacion/reportes", headers=self.nutri).status_code, 403)
        finally:
            with connection() as conn:
                conn.execute("UPDATE public.especialistas SET estado=true WHERE id_usuario=(SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com')")

    def test_report_concurrency_and_stale_moderators_do_not_duplicate(self):
        from app.modules.comunidad import moderation_storage as mod
        from app.modules.comunidad.moderation_schemas import DecisionInput, ReportInput
        post = self.publish_forum()
        with connection() as conn:
            patient = conn.execute("SELECT id_usuario FROM public.usuario WHERE correo='paciente@nura-demo.com'").fetchone()["id_usuario"]
            nutri = conn.execute("SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com'").fetchone()["id_usuario"]
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(lambda _: mod.report(patient, "publicacion", post["id"], ReportInput(motivo="Spam o publicidad")), range(6)))
        self.assertEqual(self.client.get("/api/foro/moderacion/resumen", headers=self.nutri).json()["pendientes"], 1)
        def decide(_):
            try:
                mod.decide(nutri, "publicacion", post["id"], DecisionInput(accion="ocultar", motivo="Motivo sintético", version=0))
                return 200
            except HTTPException as error:
                return error.status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(decide, range(2))), [200, 409])
        with connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM public.foro_moderacion_evento").fetchone()["n"], 1)

    def test_moderation_pagination_and_comment_context(self):
        post = self.publish_forum()
        comment = self.comment_forum(post["id"])
        self.report_forum("publicacion", post["id"])
        self.report_forum("comentario", comment["id"])
        first = self.client.get("/api/foro/moderacion/reportes?limite=1", headers=self.nutri).json()
        self.assertEqual(first["reportes"][0]["contenido"]["contexto"], post["texto"])
        second = self.client.get(f"/api/foro/moderacion/reportes?limite=1&antes={first['siguiente']}", headers=self.nutri).json()
        self.assertNotEqual(first["reportes"][0]["id"], second["reportes"][0]["id"])
        self.assertIsNone(second["siguiente"])
        self.moderation("comentario", comment["id"], "retirar")
        self.moderation("publicacion", post["id"], "retirar")
        first = self.client.get("/api/foro/moderacion/contenidos?estado=Retirado&limite=1", headers=self.nutri).json()
        second = self.client.get(f"/api/foro/moderacion/contenidos?estado=Retirado&limite=1&antes={first['siguiente']}", headers=self.nutri).json()
        self.assertNotEqual(first["contenidos"][0]["clave"], second["contenidos"][0]["clave"])
        self.assertIsNone(second["siguiente"])

    def test_reports_and_audit_survive_new_process_and_rate_limit(self):
        post = self.publish_forum()
        for _ in range(10):
            self.assertEqual(self.report_forum("publicacion", post["id"]).status_code, 200)
        self.assertEqual(self.report_forum("publicacion", post["id"]).status_code, 429)
        self.assertEqual(self.moderation("publicacion", post["id"], "retirar").status_code, 200)
        result = subprocess.run([sys.executable, "-c",
                                 "from app.modules.autenticacion.database import connection; "
                                 "c=connection(); conn=c.__enter__(); "
                                 "assert conn.execute(\"SELECT count(*) AS n FROM public.foro_reporte WHERE estado='Resuelto'\").fetchone()['n']==1; "
                                 "assert conn.execute(\"SELECT count(*) AS n FROM public.foro_moderacion_evento\").fetchone()['n']==1; "
                                 "assert conn.execute(\"SELECT estado FROM public.foro_publicacion\").fetchone()['estado']=='Retirado'; "
                                 "c.__exit__(None,None,None)"], cwd=ROOT, env=os.environ.copy(), capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_report_racing_with_hiding_cannot_leave_pending_visible_target(self):
        from app.modules.comunidad import moderation_storage as mod
        from app.modules.comunidad.moderation_schemas import DecisionInput, ReportInput
        from threading import Barrier
        post = self.publish_forum()
        comment = self.comment_forum(post["id"])
        with connection() as conn:
            uid = conn.execute("SELECT id_usuario FROM public.usuario WHERE correo='paciente@nura-demo.com'").fetchone()["id_usuario"]
            nutri = conn.execute("SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com'").fetchone()["id_usuario"]
        start = Barrier(2)
        def report():
            start.wait(timeout=10)
            try:
                mod.report(uid, "comentario", comment["id"], ReportInput(motivo="Datos personales"))
                return 200
            except HTTPException as error:
                return error.status_code
        def hide():
            start.wait(timeout=10)
            mod.decide(nutri, "comentario", comment["id"], DecisionInput(accion="ocultar", motivo="Motivo de prueba", version=0))
        with ThreadPoolExecutor(max_workers=2) as pool:
            reporting = pool.submit(report)
            hiding = pool.submit(hide)
            hiding.result(timeout=20)
            self.assertIn(reporting.result(timeout=20), (200, 404))
        self.assertEqual(self.client.get("/api/foro/moderacion/resumen", headers=self.nutri).json()["pendientes"], 0)

    def test_diary_regression(self):
        result = subprocess.run([sys.executable, "diary_smoke_test.py"], cwd=ROOT, env=os.environ.copy(), timeout=120,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def new_pending_post(self, headers=None, **extra):
        response = self.client.post('/api/foro/publicaciones', headers=headers or self.patient,
                                    json={'texto': 'Texto privado pendiente de revisión.', **extra})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.json()['estado'], 'Pendiente')
        return response.json()

    def test_moderation_approval_restore_without_reason_preserve_audit(self):
        post = self.new_pending_post()
        path = f'/api/foro/moderacion/publicacion/{post["id"]}'
        response = self.client.post(path, headers=self.nutri, json={'accion': 'aprobar', 'version': 0})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.moderation('publicacion', post['id'], 'ocultar').status_code, 200)
        response = self.client.post(path, headers=self.nutri, json={'accion': 'restaurar', 'version': 2, 'motivo': None})
        self.assertEqual(response.status_code, 200, response.text)
        with connection() as conn:
            rows = conn.execute('SELECT accion,motivo,moderadora_id,creada_en FROM public.foro_moderacion_evento ORDER BY id').fetchall()
            self.assertEqual([(r['accion'], r['motivo']) for r in rows],
                             [('aprobar', None), ('ocultar', 'Decisión sintética de prueba.'), ('restaurar', None)])
            self.assertTrue(all(row['moderadora_id'] and row['creada_en'] for row in rows))
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM public.foro_notificacion').fetchone()['n'], 1)
            before = conn.execute('SELECT to_jsonb(t) AS row FROM public.foro_moderacion_evento t ORDER BY id').fetchall()
            for _ in range(2):
                conn.execute((ROOT / 'migrations/023_foro_motivo_opcional.sql').read_text(encoding='utf-8'))
            self.assertEqual(before, conn.execute('SELECT to_jsonb(t) AS row FROM public.foro_moderacion_evento t ORDER BY id').fetchall())

    def test_moderation_reason_remains_required_for_other_actions_and_db(self):
        post = self.new_pending_post()
        path = f'/api/foro/moderacion/publicacion/{post["id"]}'
        for action in ('rechazar', 'ocultar', 'retirar', 'mantener'):
            for fields in ({}, {'motivo': None}, {'motivo': '  '}, {'motivo': 'ab'}):
                response = self.client.post(path, headers=self.nutri, json={'accion': action, 'version': 0, **fields})
                self.assertEqual(response.status_code, 422, response.text)
        with connection() as conn:
            for action in ('rechazar', 'ocultar', 'retirar', 'mantener'):
                with self.assertRaises(psycopg.errors.CheckViolation):
                    with conn.transaction():
                        conn.execute("INSERT INTO public.foro_moderacion_evento (publicacion_id,accion,estado_anterior,estado_nuevo,version_anterior,motivo) "
                                     "VALUES (%s,%s,'Pendiente','Rechazado',0,NULL)", (post['id'], action))

    def test_review_pending_is_private_optional_tag_and_moderator_queue(self):
        post = self.new_pending_post()
        self.assertIsNone(post['etiqueta'])
        self.new_pending_post(etiqueta=None)
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones'], [])
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.psico).json()['publicaciones'], [])
        self.assertEqual(len(self.client.get('/api/foro/publicaciones', headers=self.patient).json()['publicaciones']), 2)
        queue = self.client.get('/api/foro/moderacion/contenidos?estado=Pendiente', headers=self.nutri)
        self.assertEqual(queue.status_code, 200)
        self.assertEqual(len(queue.json()['contenidos']), 2)
        self.assertEqual(self.client.get('/api/foro/moderacion/resumen', headers=self.nutri).json(),
                         {'pendientes': 2, 'revision': 2, 'reportes': 0})
        for headers in (self.patient, self.other, self.psico, self.admin):
            self.assertEqual(self.client.get('/api/foro/moderacion/contenidos?estado=Pendiente', headers=headers).status_code, 403)

    def test_review_pending_blocks_indirect_interactions_even_for_owner(self):
        post = self.new_pending_post()
        path = f'/api/foro/publicaciones/{post["id"]}'
        for headers in (self.patient, self.other, self.nutri):
            for method, suffix, body in [('GET', '/comentarios', None), ('POST', '/comentarios', {'texto': 'No permitido'}),
                                         ('POST', '/apoyo', None), ('DELETE', '/apoyo', None)]:
                self.assertEqual(self.client.request(method, path + suffix, headers=headers, json=body).status_code, 404)
            self.assertEqual(self.report_forum('publicacion', post['id'], headers=headers).status_code, 404)

    def test_review_approval_then_edit_removes_public_content_and_invalidates_version(self):
        post = self.new_pending_post()
        self.assertEqual(self.moderation('publicacion', post['id'], 'aprobar').status_code, 200)
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones'][0]['texto'], post['texto'])
        version = self.client.get(f'/api/foro/moderacion/publicacion/{post["id"]}', headers=self.nutri).json()['version']
        edited = self.client.patch(f'/api/foro/publicaciones/{post["id"]}', headers=self.patient, json={'texto': 'Edición todavía privada.'})
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(edited.json()['estado'], 'Pendiente')
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones'], [])
        self.assertEqual(self.moderation('publicacion', post['id'], 'aprobar', version=version).status_code, 409)
        self.assertEqual(self.moderation('publicacion', post['id'], 'aprobar').status_code, 200)
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones'][0]['texto'], 'Edición todavía privada.')

    def test_review_rejection_placeholder_and_notifications_are_strictly_private(self):
        post = self.new_pending_post(etiqueta='Busca apoyo')
        result = self.moderation('publicacion', post['id'], 'rechazar')
        self.assertEqual(result.status_code, 200, result.text)
        for headers in (self.other, self.psico):
            response = self.client.get('/api/foro/publicaciones', headers=headers)
            self.assertEqual(response.json()['publicaciones'], [{'id': post['id'], 'estado': 'NoDisponible'}])
            for private in (post['texto'], post['autor'], 'Busca apoyo', 'Decisión sintética'):
                self.assertNotIn(private, response.text)
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.patient).json()['publicaciones'][0]['estado'], 'Rechazado')
        notice = self.client.get('/api/foro/notificaciones', headers=self.patient)
        self.assertEqual(notice.headers['cache-control'], 'no-store')
        item = notice.json()['notificaciones'][0]
        self.assertEqual(item['motivo'], 'Decisión sintética de prueba.')
        self.assertEqual(item['contenido_id'], post['id'])
        for headers in (self.other, self.nutri, self.psico):
            self.assertEqual(self.client.get('/api/foro/notificaciones', headers=headers).json()['notificaciones'], [])
            self.assertEqual(self.client.post(f'/api/foro/notificaciones/{item["id"]}/leida', headers=headers).status_code, 404)
        self.assertEqual(self.client.get('/api/foro/notificaciones/resumen', headers=self.patient).json()['no_leidas'], 1)
        for _ in range(2):
            self.assertEqual(self.client.post(f'/api/foro/notificaciones/{item["id"]}/leida', headers=self.patient).status_code, 200)
        self.assertEqual(self.client.get('/api/foro/notificaciones/resumen', headers=self.patient).json()['no_leidas'], 0)
        self.assertTrue(self.client.get('/api/foro/notificaciones', headers=self.patient).json()['notificaciones'][0]['leida'])
        self.assertEqual(self.client.get('/api/foro/notificaciones').status_code, 401)
        self.assertEqual(self.client.get('/api/foro/notificaciones', headers=self.admin).status_code, 403)

    def test_review_comment_pending_approval_rejection_and_parent_gate(self):
        post = self.publish_forum()
        path = f'/api/foro/publicaciones/{post["id"]}/comentarios'
        response = self.client.post(path, headers=self.other, json={'texto': 'Respuesta privada de prueba.'})
        self.assertEqual(response.status_code, 201)
        comment = response.json()
        self.assertEqual(comment['estado'], 'Pendiente')
        self.assertEqual(self.client.get(path, headers=self.patient).json()['comentarios'], [])
        self.assertEqual(self.client.get(path, headers=self.other).json()['comentarios'][0]['texto'], comment['texto'])
        self.assertEqual(self.client.get(path, headers=self.nutri).json()['comentarios'][0]['texto'], comment['texto'])
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.patient).json()['publicaciones'][0]['total_comentarios'], 0)
        self.assertEqual(self.moderation('comentario', comment['id'], 'rechazar').status_code, 200)
        self.assertEqual(self.client.get(path, headers=self.patient).json()['comentarios'], [{'id': comment['id'], 'estado': 'NoDisponible'}])
        notice = self.client.get('/api/foro/notificaciones', headers=self.other).json()['notificaciones'][0]
        self.assertEqual((notice['tipo'], notice['contenido_id']), ('comentario', comment['id']))
        self.assertEqual(self.moderation('comentario', comment['id'], 'restaurar').status_code, 200)
        self.assertEqual(self.client.get(path, headers=self.patient).json()['comentarios'][0]['texto'], comment['texto'])
        self.client.patch(f'/api/foro/publicaciones/{post["id"]}', headers=self.patient, json={'texto': 'Padre en revisión.'})
        self.assertEqual(self.client.get(path, headers=self.other).status_code, 404)

    def test_review_notifications_paginate_without_duplicates_and_survive_login(self):
        for _ in range(3):
            post = self.new_pending_post()
            self.assertEqual(self.moderation('publicacion', post['id'], 'rechazar').status_code, 200)
        first = self.client.get('/api/foro/notificaciones?limite=2', headers=self.patient).json()
        second = self.client.get(f'/api/foro/notificaciones?limite=2&antes={first["siguiente"]}', headers=self.patient).json()
        ids = [item['id'] for item in first['notificaciones'] + second['notificaciones']]
        self.assertEqual(len(set(ids)), 3)
        self.assertIsNone(second['siguiente'])
        session = self.client.post('/login', json={'correo': 'paciente@nura-demo.com', 'password': PASSWORD}).json()
        self.assertEqual(self.client.get('/api/foro/notificaciones/resumen', headers={'Authorization': 'Bearer ' + session['access_token']}).json()['no_leidas'], 3)

    def test_review_repeated_migration_preserves_content_states_and_pins(self):
        old = self.publish_forum()
        comment = self.comment_forum(old['id'])
        pending = self.new_pending_post()
        rejected = self.new_pending_post()
        self.moderation('publicacion', rejected['id'], 'rechazar')
        self.pin(1)
        with connection() as conn:
            tables = ('foro_publicacion', 'foro_comentario', 'foro_moderacion_evento', 'foro_notificacion', 'facebook_fijada')
            before = {table: conn.execute(f'SELECT to_jsonb(t) AS row FROM public.{table} t ORDER BY to_jsonb(t)::text').fetchall() for table in tables}
            for _ in range(2):
                conn.execute((ROOT / 'migrations/022_foro_revision_previa.sql').read_text(encoding='utf-8'))
            after = {table: conn.execute(f'SELECT to_jsonb(t) AS row FROM public.{table} t ORDER BY to_jsonb(t)::text').fetchall() for table in tables}
            self.assertEqual(conn.execute('SELECT estado FROM public.foro_publicacion WHERE id=%s', (old['id'],)).fetchone()['estado'], 'Visible')
            self.assertEqual(conn.execute('SELECT estado FROM public.foro_comentario WHERE id=%s', (comment['id'],)).fetchone()['estado'], 'Visible')
            self.assertEqual(conn.execute('SELECT estado FROM public.foro_publicacion WHERE id=%s', (pending['id'],)).fetchone()['estado'], 'Pendiente')
        self.assertEqual(before, after)

    def create_tag(self, name):
        result = self.client.post('/api/foro/moderacion/etiquetas', headers=self.nutri, json={'nombre': name})
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()

    def test_tags_authorization_and_private_cache(self):
        tag = self.create_tag('Permisos de etiquetas')
        base = '/api/foro/moderacion/etiquetas'
        for headers in ({}, self.patient, self.psico, self.admin):
            expected = 403 if headers else 401
            for method, path, body in [('GET', base, None), ('POST', base, {'nombre': 'No autorizada'}),
                                       ('PATCH', f'{base}/{tag["id"]}', {'nombre': 'No autorizada'}),
                                       ('DELETE', f'{base}/{tag["id"]}', None),
                                       ('GET', '/api/foro/moderacion/bandeja?grupo=pendientes', None)]:
                self.assertEqual(self.client.request(method, path, headers=headers, json=body).status_code, expected)
        response = self.client.get('/api/foro/etiquetas', headers=self.patient)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers['cache-control'], 'no-store')
        self.assertIn('Reflexión', [item['nombre'] for item in response.json()])
        self.assertEqual(self.client.get('/api/foro/etiquetas').status_code, 401)
        with connection() as conn:
            conn.execute("UPDATE public.especialistas SET estado=false WHERE id_usuario=(SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com')")
        try:
            self.assertEqual(self.client.post(base, headers=self.nutri, json={'nombre': 'Inactiva'}).status_code, 403)
        finally:
            with connection() as conn:
                conn.execute("UPDATE public.especialistas SET estado=true WHERE id_usuario=(SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com')")

    def test_tags_validate_names_duplicates_and_catalog(self):
        tag = self.create_tag('  Vida   cotidiana  ')
        self.assertEqual(tag['nombre'], 'Vida cotidiana')
        for name in ('', ' ', 'x', 'z' * 33):
            self.assertEqual(self.client.post('/api/foro/moderacion/etiquetas', headers=self.nutri, json={'nombre': name}).status_code, 422)
        self.assertEqual(self.client.post('/api/foro/moderacion/etiquetas', headers=self.nutri, json={'nombre': 'VIDA COTIDIANA'}).status_code, 409)
        self.assertEqual(self.client.patch(f'/api/foro/moderacion/etiquetas/{tag["id"]}', headers=self.nutri,
                                          json={'nombre': 'Reflexión'}).status_code, 409)
        self.assertEqual(self.client.post('/api/foro/publicaciones', headers=self.patient,
                                         json={'texto': 'Etiqueta fuera del catálogo.', 'etiqueta': 'No existe'}).status_code, 422)
        post = self.new_pending_post(etiqueta=tag['nombre'])
        self.assertEqual(post['etiqueta'], tag['nombre'])
        with connection() as conn:
            with self.assertRaises(psycopg.errors.ForeignKeyViolation):
                with conn.transaction():
                    conn.execute('UPDATE public.foro_publicacion SET etiqueta=%s WHERE id=%s', ('No existe', post['id']))

    def test_tag_rename_preserves_review_and_invalidates_old_decision(self):
        tag = self.create_tag('Etiqueta anterior de prueba')
        post = self.new_pending_post(etiqueta=tag['nombre'])
        response = self.client.patch(f'/api/foro/moderacion/etiquetas/{tag["id"]}', headers=self.nutri,
                                     json={'nombre': 'Etiqueta renombrada de prueba'})
        self.assertEqual(response.status_code, 200, response.text)
        row = self.client.get('/api/foro/publicaciones', headers=self.patient).json()['publicaciones'][0]
        self.assertEqual(row['etiqueta'], 'Etiqueta renombrada de prueba')
        self.assertEqual(row['estado'], 'Pendiente')
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones'], [])
        self.assertEqual(self.moderation('publicacion', post['id'], 'aprobar', version=0).status_code, 409)
        self.assertEqual(self.moderation('publicacion', post['id'], 'aprobar').status_code, 200)

    def test_tag_delete_preserves_search_and_existing_post_edits(self):
        tag = self.create_tag('Etiqueta para eliminar')
        post = self.new_pending_post(etiqueta=tag['nombre'])
        self.moderation('publicacion', post['id'], 'aprobar')
        removed = self.client.delete(f'/api/foro/moderacion/etiquetas/{tag["id"]}', headers=self.nutri)
        self.assertEqual(removed.status_code, 200)
        self.assertFalse(removed.json()['activa'])
        self.assertEqual(self.client.post('/api/foro/publicaciones', headers=self.patient,
                                         json={'texto': 'No elegir etiqueta eliminada.', 'etiqueta': tag['nombre']}).status_code, 422)
        tags = self.client.get('/api/foro/etiquetas', headers=self.other).json()
        self.assertIn({'id': tag['id'], 'nombre': tag['nombre'], 'activa': False}, tags)
        page = self.client.get('/api/foro/publicaciones', headers=self.other, params={'etiqueta': tag['nombre']}).json()
        self.assertEqual([row['id'] for row in page['publicaciones']], [post['id']])
        other_post = self.new_pending_post()
        self.assertEqual(self.client.patch(f'/api/foro/publicaciones/{other_post["id"]}', headers=self.patient,
                                          json={'texto': 'No asignar etiqueta inactiva.', 'etiqueta': tag['nombre']}).status_code, 422)
        edited = self.client.patch(f'/api/foro/publicaciones/{post["id"]}', headers=self.patient,
                                   json={'texto': 'Conservar etiqueta anterior al editar.', 'etiqueta': tag['nombre']})
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json()['estado'], 'Pendiente')
        self.assertEqual(edited.json()['etiqueta'], tag['nombre'])
        reactivated = self.create_tag(tag['nombre'])
        self.assertEqual(reactivated['id'], tag['id'])
        self.assertTrue(reactivated['activa'])

    def test_tag_filter_privacy_and_pagination(self):
        tag = self.create_tag('Filtro privado')
        expected = []
        for _ in range(3):
            post = self.new_pending_post(etiqueta=tag['nombre'])
            self.moderation('publicacion', post['id'], 'aprobar')
            expected.append(post['id'])
        rejected = self.new_pending_post(etiqueta=tag['nombre'])
        self.moderation('publicacion', rejected['id'], 'quitar')
        self.new_pending_post(etiqueta=tag['nombre'])
        self.publish_forum()
        first = self.client.get('/api/foro/publicaciones', headers=self.other, params={'etiqueta': tag['nombre'], 'limite': 2}).json()
        second = self.client.get('/api/foro/publicaciones', headers=self.other, params={'etiqueta': tag['nombre'], 'limite': 2, 'antes': first['siguiente']}).json()
        self.assertEqual([row['id'] for row in first['publicaciones'] + second['publicaciones']], list(reversed(expected)))
        self.assertIsNone(second['siguiente'])
        self.assertTrue(all(row['etiqueta'] == tag['nombre'] for row in first['publicaciones']))
        all_posts = self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones']
        self.assertIn({'id': rejected['id'], 'estado': 'NoDisponible'}, all_posts)
        empty = self.client.get('/api/foro/publicaciones', headers=self.other, params={'etiqueta': 'Sin coincidencias'}).json()
        self.assertEqual(empty, {'publicaciones': [], 'siguiente': None})

    def test_deleted_private_tag_does_not_leak_through_catalog(self):
        tag = self.create_tag('Etiqueta privada eliminada')
        post = self.new_pending_post(etiqueta=tag['nombre'])
        self.moderation('publicacion', post['id'], 'quitar')
        self.client.delete(f'/api/foro/moderacion/etiquetas/{tag["id"]}', headers=self.nutri)
        self.assertNotIn(tag['nombre'], self.client.get('/api/foro/etiquetas', headers=self.other).text)
        result = self.client.get('/api/foro/publicaciones', headers=self.other, params={'etiqueta': tag['nombre']}).json()
        self.assertEqual(result, {'publicaciones': [], 'siguiente': None})

    def test_tag_migration_repeat_does_not_reactivate_or_recreate_old_names(self):
        tag = self.create_tag('Etiqueta de migración')
        post = self.new_pending_post(etiqueta=tag['nombre'])
        renamed = 'Etiqueta migración renombrada'
        self.client.patch(f'/api/foro/moderacion/etiquetas/{tag["id"]}', headers=self.nutri, json={'nombre': renamed})
        self.client.delete(f'/api/foro/moderacion/etiquetas/{tag["id"]}', headers=self.nutri)
        with connection() as conn:
            before = conn.execute('SELECT to_jsonb(t) AS row FROM public.foro_publicacion t ORDER BY id').fetchall()
            tags = conn.execute('SELECT * FROM public.foro_etiqueta ORDER BY id').fetchall()
            for _ in range(2):
                conn.execute((ROOT / 'migrations/024_foro_etiquetas.sql').read_text(encoding='utf-8'))
            self.assertEqual(tags, conn.execute('SELECT * FROM public.foro_etiqueta ORDER BY id').fetchall())
            self.assertEqual(before, conn.execute('SELECT to_jsonb(t) AS row FROM public.foro_publicacion t ORDER BY id').fetchall())
            self.assertEqual(conn.execute('SELECT etiqueta FROM public.foro_publicacion WHERE id=%s', (post['id'],)).fetchone()['etiqueta'], renamed)

    def test_simple_queues_group_states_and_reports_without_duplicates(self):
        visible = self.publish_forum()
        self.report_forum('publicacion', visible['id'])
        self.report_forum('publicacion', visible['id'], headers=self.other)
        pending = self.new_pending_post()
        excluded = []
        for action in ('rechazar', 'ocultar', 'retirar'):
            post = self.new_pending_post() if action == 'rechazar' else self.publish_forum()
            self.moderation('publicacion', post['id'], action)
            excluded.append(post['id'])
        first = self.client.get('/api/foro/moderacion/bandeja?grupo=pendientes&limite=1', headers=self.nutri).json()
        second = self.client.get(f'/api/foro/moderacion/bandeja?grupo=pendientes&limite=1&antes={first["siguiente"]}', headers=self.nutri).json()
        self.assertEqual({row['id'] for row in first['contenidos'] + second['contenidos']}, {visible['id'], pending['id']})
        self.assertIsNone(second['siguiente'])
        other = self.client.get('/api/foro/moderacion/bandeja?grupo=otros', headers=self.nutri).json()['contenidos']
        self.assertEqual({row['id'] for row in other}, set(excluded))
        self.assertEqual(self.client.get('/api/foro/moderacion/resumen', headers=self.nutri).json()['pendientes'], 2)
        reports = self.client.get('/api/foro/moderacion/reportes', headers=self.nutri,
                                  params={'tipo': 'publicacion', 'contenido_id': visible['id'], 'limite': 1}).json()
        self.assertEqual(len(reports['reportes']), 1)
        self.assertIsNotNone(reports['siguiente'])
        self.assertEqual(reports['reportes'][0]['contenido']['id'], visible['id'])
        self.assertEqual(self.client.get('/api/foro/moderacion/reportes?tipo=publicacion', headers=self.nutri).status_code, 422)

    def test_tag_migration_does_not_recreate_renamed_initial_tag(self):
        with connection() as conn:
            try:
                conn.execute("UPDATE public.foro_etiqueta SET nombre='Nombre inicial cambiado' WHERE nombre='Del taller'")
                before = conn.execute('SELECT id, nombre, activa FROM public.foro_etiqueta ORDER BY id').fetchall()
                conn.execute((ROOT / 'migrations/024_foro_etiquetas.sql').read_text(encoding='utf-8'))
                self.assertEqual(before, conn.execute('SELECT id, nombre, activa FROM public.foro_etiqueta ORDER BY id').fetchall())
            finally:
                conn.rollback()  # Solo revierte la preparación sintética de este caso.

    def test_concurrent_tag_creation_cannot_duplicate_names(self):
        from app.modules.comunidad.tag_storage import create_tag
        from app.modules.comunidad.forum_schemas import ForumTagInput
        def create(_):
            try:
                create_tag(ForumTagInput(nombre='Etiqueta concurrente única'))
                return 201
            except HTTPException as error:
                return error.status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(create, range(2))), [201, 409])

    def test_simple_decisions_preserve_audit_private_reason_and_restore(self):
        post = self.new_pending_post()
        path = f'/api/foro/moderacion/publicacion/{post["id"]}'
        for reason in (None, 'ab', '  '):
            self.assertEqual(self.client.post(path, headers=self.nutri, json={'accion': 'quitar', 'version': 0, 'motivo': reason}).status_code, 422)
        removed = self.moderation('publicacion', post['id'], 'quitar')
        self.assertEqual(removed.status_code, 200)
        self.assertEqual(removed.json()['estado'], 'Rechazado')
        approved = self.client.post(path, headers=self.nutri, json={'accion': 'aprobar', 'version': removed.json()['version']})
        self.assertEqual(approved.status_code, 200, approved.text)
        self.assertEqual(approved.json()['estado'], 'Visible')
        self.report_forum('publicacion', post['id'])
        approved = self.client.post(path, headers=self.nutri, json={'accion': 'aprobar', 'version': approved.json()['version']})
        self.assertEqual(approved.status_code, 200, approved.text)
        self.assertEqual(self.client.get('/api/foro/moderacion/resumen', headers=self.nutri).json()['pendientes'], 0)
        removed = self.moderation('publicacion', post['id'], 'quitar')
        self.assertEqual(removed.json()['estado'], 'Retirado')
        self.assertEqual(self.client.get('/api/foro/publicaciones', headers=self.other).json()['publicaciones'], [])
        with connection() as conn:
            rows = conn.execute('SELECT accion, motivo FROM public.foro_moderacion_evento WHERE publicacion_id=%s ORDER BY id', (post['id'],)).fetchall()
        self.assertEqual([row['accion'] for row in rows], ['rechazar', 'restaurar', 'aprobar', 'retirar'])
        self.assertIsNone(rows[1]['motivo'])
        self.assertIsNone(rows[2]['motivo'])
        notices = self.client.get('/api/foro/notificaciones', headers=self.patient).json()['notificaciones']
        self.assertEqual(len(notices), 2)
        self.assertTrue(all(item['motivo'] == 'Decisión sintética de prueba.' for item in notices))

    def test_simple_comment_decision_keeps_parent_gate(self):
        parent = self.publish_forum()
        comment = self.comment_forum(parent['id'])
        self.moderation('comentario', comment['id'], 'quitar')
        self.moderation('publicacion', parent['id'], 'quitar')
        approved = self.moderation('comentario', comment['id'], 'aprobar')
        self.assertEqual(approved.status_code, 200)
        path = f'/api/foro/publicaciones/{parent["id"]}/comentarios'
        self.assertEqual(self.client.get(path, headers=self.other).status_code, 404)
        self.moderation('publicacion', parent['id'], 'aprobar')
        self.assertEqual(self.client.get(path, headers=self.other).json()['comentarios'][0]['id'], comment['id'])

    def test_review_concurrent_decisions_make_one_event_and_notification(self):
        from app.modules.comunidad import moderation_storage as mod
        from app.modules.comunidad.moderation_schemas import DecisionInput
        post = self.new_pending_post()
        with connection() as conn:
            uid = conn.execute("SELECT id_usuario FROM public.usuario WHERE correo='nutri@nura-demo.com'").fetchone()['id_usuario']
        def decide(_):
            try:
                mod.decide(uid, 'publicacion', post['id'], DecisionInput(accion='rechazar', motivo='Motivo privado concurrente.', version=0))
                return 200
            except HTTPException as error:
                return error.status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(decide, range(2))), [200, 409])
        with connection() as conn:
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM public.foro_moderacion_evento').fetchone()['n'], 1)
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM public.foro_notificacion').fetchone()['n'], 1)


if __name__ == "__main__":
    unittest.main()
