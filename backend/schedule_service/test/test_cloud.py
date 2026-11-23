"""Seguridad del procesador HTTP y conexiones TLS en funciones."""
import os
import ssl
import unittest
from unittest.mock import patch, MagicMock, AsyncMock
from fastapi.testclient import TestClient
from sqlalchemy.pool import NullPool
from app.main import app
from app import cloud_jobs
from app.database import make_engine
from app.google_calendar_auth import GoogleSetupError
from app.google_meet import GoogleMeetClient


class CloudTests(unittest.TestCase):
    def test_procesador_no_autorizado_no_inicia_google(self):
        with patch.dict(os.environ, CRON_SECRET="secreto-solo-test" * 3), patch.object(GoogleMeetClient, "desde_entorno") as google:
            r = TestClient(app).get("/internal/agenda")
            self.assertEqual(r.status_code, 401)
            google.assert_not_called()

    def test_programacion_en_preview_no_inicia_google_ni_modifica_citas(self):
        secret = "secreto-solo-test" * 3
        with patch.dict(os.environ, CRON_SECRET=secret, NURA_CLOUD_JOBS_MODE="simulation"), patch.object(cloud_jobs, "AsyncSessionLocal") as sesiones, patch.object(GoogleMeetClient, "desde_entorno") as google, patch.object(cloud_jobs, "vencer_solicitudes") as vencer:
            db = sesiones.return_value.__aenter__.return_value
            result = MagicMock()
            result.scalar_one.return_value = 0
            db.execute = AsyncMock(return_value=result)
            response = TestClient(app).get("/internal/agenda", headers={"Authorization": "Bearer " + secret})
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json()["simulacion"])
            google.assert_not_called()
            vencer.assert_not_called()

    def test_tls_y_pool_por_invocacion(self):
        with patch.dict(os.environ, VERCEL="1", DB_SSLMODE="verify-full", DB_HOST="example.neon.tech"), patch("app.database.create_async_engine", return_value=MagicMock()) as create:
            make_engine("nura_test")
            options = create.call_args.kwargs
            self.assertIs(options["poolclass"], NullPool)
            context = options["connect_args"]["ssl"]
            self.assertTrue(context.check_hostname)
            self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)

    def test_pooler_se_rechaza_para_no_perder_lock_de_meet(self):
        with patch.dict(os.environ, VERCEL="1", DB_HOST="example-pooler.neon.tech"):
            with self.assertRaises(RuntimeError):
                make_engine("nura_test")

    def test_token_json_invalido_no_expone_el_valor(self):
        for token in ["secreto-invalido", "{}", "x" * 65537]:
            with self.subTest(token_length=len(token)), patch("app.google_meet.os.getenv", return_value=token):
                with self.assertRaises(GoogleSetupError) as error:
                    GoogleMeetClient.desde_entorno()
                self.assertNotIn(token, str(error.exception))


if __name__ == "__main__":
    unittest.main()
