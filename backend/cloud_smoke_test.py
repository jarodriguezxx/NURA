"""Contrato de las tareas privadas; no conecta a bases ni envia correos."""
import os
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app
from app import cloud_jobs


class CloudJobsTests(unittest.TestCase):
    def test_limite_nube_no_modifica_valores_locales(self):
        from app.upload_limits import upload_limit
        with patch.dict(os.environ, NURA_UPLOAD_MAX_MB="4"):
            self.assertEqual(upload_limit(10), 4 * 1024 * 1024)
            self.assertEqual(upload_limit(6), 4 * 1024 * 1024)
        with patch.dict(os.environ, NURA_UPLOAD_MAX_MB=""):
            self.assertEqual(upload_limit(10), 10 * 1024 * 1024)
            self.assertEqual(upload_limit(6), 6 * 1024 * 1024)

    def setUp(self):
        self.client = TestClient(app)

    def test_no_configuracion_ni_autorizacion_no_consulta_datos(self):
        with patch.object(cloud_jobs.recordatorios, "connection") as database:
            with patch.dict(os.environ, CRON_SECRET=""):
                self.assertEqual(self.client.get("/internal/recordatorios").status_code, 503)
            with patch.dict(os.environ, CRON_SECRET="secreto-solo-test" * 3):
                self.assertEqual(self.client.get("/internal/recordatorios").status_code, 401)
                self.assertEqual(self.client.get("/internal/recordatorios", headers={"Authorization": "Bearer incorrecto"}).status_code, 401)
            database.assert_not_called()

    def test_programacion_sin_activacion_explicita_no_envia(self):
        secret = "secreto-solo-test" * 3
        for mode in ("simulation", "", "error-tipografico"):
            with self.subTest(mode=mode), patch.dict(os.environ, CRON_SECRET=secret, NURA_CLOUD_JOBS_MODE=mode), patch.object(cloud_jobs.recordatorios, "connection") as database, patch.object(cloud_jobs.recordatorios, "candidatos", return_value=[]), patch.object(cloud_jobs.recordatorios, "enviar_pendientes") as enviar:
                database.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = {"total": 0}
                r = self.client.get("/internal/recordatorios", headers={"Authorization": "Bearer " + secret})
                self.assertEqual(r.status_code, 200)
                self.assertTrue(r.json()["simulacion"])
                enviar.assert_not_called()

    def test_simulacion_no_envia_y_no_expone_destinatarios(self):
        secret = "secreto-solo-test" * 3
        with patch.dict(os.environ, CRON_SECRET=secret), patch.object(cloud_jobs.recordatorios, "connection") as database, patch.object(cloud_jobs.recordatorios, "candidatos", return_value=[{"correo": "privado@example.com"}] * 15), patch.object(cloud_jobs.recordatorios, "enviar_pendientes") as enviar:
            database.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = {"total": 2}
            r = self.client.get("/internal/recordatorios?simular=true", headers={"Authorization": "Bearer " + secret})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json(), {"pendientes": 15, "lote": 10, "revision": 2, "simulacion": True})
            self.assertNotIn("privado", r.text)
            enviar.assert_not_called()


if __name__ == "__main__":
    unittest.main()
