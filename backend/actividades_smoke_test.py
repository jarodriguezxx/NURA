"""Checks the catalogue and applications in a disposable PostgreSQL database."""
import os
import secrets
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import psycopg
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from psycopg import sql

BASE = Path(__file__).resolve().parent


def run():
    load_dotenv(BASE / ".env")
    config = dict(host=os.getenv("DB_HOST", "127.0.0.1"), port=os.getenv("DB_PORT", "5433"),
                  user=os.getenv("DB_USER", "admin"), password=os.getenv("DB_PASSWORD", ""),
                  connect_timeout=5)
    name = "nura_auth_test_actividades_" + secrets.token_hex(5)
    with psycopg.connect(**config, dbname="postgres", autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    try:
        with psycopg.connect(**config, dbname=name) as conn:
            conn.execute("""CREATE TABLE usuario(id_usuario integer PRIMARY KEY, nombre text, correo text, tipo text);
                INSERT INTO usuario VALUES (1,'Paciente A','a@example.invalid','Paciente'),
                (2,'Paciente B','b@example.invalid','Paciente'), (3,'Especialista','c@example.invalid','Nutrióloga')""")
            for migration in ("005_talleres.sql", "012_actividades_solicitudes.sql"):
                conn.execute((BASE / "migrations" / migration).read_text(encoding="utf-8"))
            for activity_id, state, shift, capacity in ((10, "Publicado", 2, 5), (11, "Borrador", 2, 5),
                                                        (12, "Cerrado", 2, 5), (13, "Publicado", -2, 5),
                                                        (14, "Publicado", 2, 1)):
                conn.execute("""INSERT INTO taller(id_taller,nombre,estado,fecha_inicio,cupo_maximo,creada_por)
                                VALUES (%s,%s,%s,(now() AT TIME ZONE 'America/Mazatlan')::date + %s,%s,3)""",
                             (activity_id, "Actividad " + str(activity_id), state, shift, capacity))
            conn.execute("INSERT INTO taller_inscripcion(id_taller,id_paciente,inscrita_por) VALUES (14,2,3)")
        with patch.dict(os.environ, {"DB_NAME": name, "AUTH_MODE": "postgres"}):
            from app.main import app
            from app.modules.autenticacion.service import issue_session
            def headers(user, role="Paciente"):
                return {"Authorization": "Bearer " + issue_session(user, role)["access_token"]}
            with TestClient(app) as client:
                endpoint = "/api/v1/actividades"
                assert client.get(endpoint + "/proximas").status_code == 401
                assert client.get(endpoint + "/proximas", headers=headers(3, "Nutrióloga")).status_code == 403
                catalog = client.get(endpoint + "/proximas", headers=headers(1)).json()
                assert {item["id"] for item in catalog["actividades"]} == {10, 14}, catalog
                assert set(catalog["actividades"][0]) == {"id", "nombre", "descripcion", "fecha_inicio",
                    "fecha_fin", "modalidad", "cupo_maximo", "lugares_disponibles", "inscrita", "solicitud"}
                assert client.get(endpoint + "/proximas?q=Actividad%2010", headers=headers(1)).json()["total"] == 1
                assert len(client.get(endpoint + "/proximas?limit=1&offset=1", headers=headers(1)).json()["actividades"]) == 1
                assert client.get(endpoint + "/proximas?limit=0", headers=headers(1)).status_code == 422
                def apply(_):
                    return client.post(endpoint + "/10/solicitudes", headers=headers(1))
                with ThreadPoolExecutor(max_workers=4) as pool:
                    results = list(pool.map(apply, range(4)))
                assert all(result.status_code == 201 and result.json() == {"estado": "en_revision"} for result in results)
                assert client.post(endpoint + "/11/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/12/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/13/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/14/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/14/solicitudes", headers=headers(2)).json() == {"estado": "inscrita"}
                assert client.post(endpoint + "/999/solicitudes", headers=headers(1)).status_code == 404
                a = client.get(endpoint + "/proximas", headers=headers(1)).json()["actividades"]
                b = client.get(endpoint + "/proximas", headers=headers(2)).json()["actividades"]
                assert next(item for item in a if item["id"] == 10)["solicitud"] == "en_revision"
                assert next(item for item in b if item["id"] == 10)["solicitud"] is None
        with psycopg.connect(**config, dbname=name) as conn:
            assert conn.execute("SELECT count(*) FROM taller_solicitud WHERE id_taller=10 AND id_paciente=1").fetchone()[0] == 1
            assert conn.execute("SELECT count(*) FROM taller_inscripcion WHERE id_taller=10").fetchone()[0] == 0
        print("OK: catalogo publicado, fechas, permisos, busqueda, paginacion, cupo, solicitudes concurrentes y aislamiento.")
    finally:
        assert name.startswith("nura_auth_test_actividades_")
        with psycopg.connect(**config, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))


if __name__ == "__main__":
    run()
