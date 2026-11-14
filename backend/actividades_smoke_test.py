"""Checks the catalogue and applications in a disposable PostgreSQL database."""
import os
import secrets
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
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
                (2,'Paciente B','b@example.invalid','Paciente'), (3,'Especialista','c@example.invalid','Nutrióloga'), (4,'Otra especialista','d@example.invalid','Nutrióloga')""")
            for migration in ("005_talleres.sql", "006_talleres_recursos.sql", "007_talleres_ediciones.sql",
                              "011_talleres_solicitudes.sql", "012_talleres_fichas.sql",
                              "013_talleres_comentarios.sql", "014_talleres_orden.sql", "017_actividades_tipo_cupos.sql",
                              "018_actividades_costo_acceso.sql", "019_actividades_reserva_pago.sql", "020_actividades_comprobantes.sql",
                              "021_recordatorios_actividades.sql"):
                conn.execute((BASE / "migrations" / migration).read_text(encoding="utf-8"))
            for activity_id, state, shift, capacity in ((10, "Publicado", 2, 5), (11, "Borrador", 2, 5),
                                                        (12, "Cerrado", 2, 5), (13, "Publicado", -2, 5),
                                                        (14, "Publicado", 2, 1)):
                conn.execute("""INSERT INTO taller(id_taller,nombre,estado,fecha_inicio,cupo_maximo,creada_por)
                                VALUES (%s,%s,%s,(now() AT TIME ZONE 'America/Mazatlan')::date + %s,%s,3)""",
                             (activity_id, "Actividad " + str(activity_id), state, shift, capacity))
            conn.execute("INSERT INTO taller_inscripcion(id_taller,id_paciente,inscrita_por) VALUES (14,2,3)")
            conn.execute("""CREATE TABLE taller_solicitud (
                id_taller bigint, id_paciente bigint, estado text, creada_en timestamptz DEFAULT now());
                INSERT INTO taller_solicitud (id_taller,id_paciente,estado)
                VALUES (10,2,'en_revision'), (14,2,'en_revision')""")
            migration = (BASE / "migrations/016_integrar_postulaciones.sql").read_text(encoding="utf-8")
            for _ in range(2):
                conn.execute(migration)
            assert conn.execute("SELECT estado FROM taller_inscripcion WHERE id_taller=14 AND id_paciente=2").fetchone()[0] == "Aceptada"
        with patch.dict(os.environ, {"DB_NAME": name, "AUTH_MODE": "postgres"}):
            from app.main import app
            from app.modules.talleres.database import connection
            from recordatorios_actividades import candidatos, enviar_pendientes, mensaje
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
                    "fecha_fin", "modalidad", "cupo_maximo", "palabras_clave", "lugares_disponibles", "inscrita", "solicitud",
                    "tipo_programa", "hora_inicio", "ponente", "numero_sesiones", "calendario", "precio_centavos", "sede",
                    "reserva_pago_hasta", "precio_reservado_centavos"}
                assert client.get(endpoint + "/proximas?q=Actividad%2010", headers=headers(1)).json()["total"] == 1
                assert len(client.get(endpoint + "/proximas?limit=1&offset=1", headers=headers(1)).json()["actividades"]) == 1
                assert client.get(endpoint + "/proximas?limit=0", headers=headers(1)).status_code == 422
                def apply(_):
                    return client.post(endpoint + "/10/solicitudes", headers=headers(1))
                with ThreadPoolExecutor(max_workers=4) as pool:
                    results = list(pool.map(apply, range(4)))
                assert all(result.status_code == 201 and result.json()["solicitud"] == "Pendiente" for result in results)
                assert client.post(endpoint + "/11/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/12/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/13/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/14/solicitudes", headers=headers(1)).status_code == 409
                assert client.post(endpoint + "/14/solicitudes", headers=headers(2)).json()["solicitud"] == "Aceptada"
                assert client.post(endpoint + "/999/solicitudes", headers=headers(1)).status_code == 404
                a = client.get(endpoint + "/proximas", headers=headers(1)).json()["actividades"]
                b = client.get(endpoint + "/proximas", headers=headers(2)).json()["actividades"]
                assert next(item for item in a if item["id"] == 10)["solicitud"] == "Pendiente"
                assert next(item for item in b if item["id"] == 10)["solicitud"] == "Pendiente"
                specialist = headers(3, "Nutrióloga")
                course = client.get("/api/v1/workshops/10", headers=specialist).json()
                assert {item["id"] for item in course["solicitudes"]} == {1, 2}
                decision = client.patch("/api/v1/workshops/10/requests/1", headers=specialist, json={"accion": "aceptar"})
                assert decision.status_code == 200, decision.text
                catalog = client.get(endpoint + "/proximas", headers=headers(1)).json()["actividades"]
                assert next(item for item in catalog if item["id"] == 10)["inscrita"] is True
                other = client.get(endpoint + "/proximas", headers=headers(2)).json()["actividades"]
                assert next(item for item in other if item["id"] == 10)["solicitud"] == "Pendiente"

                workshops = "/api/v1/workshops"
                today = datetime.now(ZoneInfo("America/Mazatlan")).date()
                first, second = [(today + timedelta(days=days)).isoformat() for days in (3, 5)]
                meeting = "https://example.invalid/reunion-de-prueba"
                schedule = [{"fecha": first, "modalidad": "En línea", "hora": "10:15", "enlace": meeting},
                            {"fecha": second, "modalidad": "Presencial", "hora": "11:30", "sede": "Sala de prueba"}]
                public_schedule = [{key: value for key, value in session.items() if key != "enlace"}
                                   for session in schedule]
                mixed = {"nombre": "Taller mixto", "tipo_programa": "Taller",
                         "modalidad": "En línea y presencial", "estado": "Publicado", "cupo_maximo": 1,
                         "precio_centavos": 15050}
                for invalid in ([], schedule[:1], [schedule[0], {**schedule[1], "fecha": first}]):
                    response = client.post(workshops, headers=specialist, json={**mixed, "calendario": invalid})
                    assert response.status_code == 422, response.text
                invalid_url = [{**schedule[0], "enlace": "javascript:alert(1)"}, schedule[1]]
                assert client.post(workshops, headers=specialist,
                                   json={**mixed, "calendario": invalid_url}).status_code == 422
                assert client.post(workshops, headers=specialist,
                                   json={**mixed, "calendario": schedule, "precio_centavos": -10}).status_code == 422
                created = client.post(workshops, headers=specialist, json={**mixed, "calendario": schedule[::-1]})
                assert created.status_code == 201, created.text
                workshop = created.json()
                assert workshop["calendario"] == schedule and workshop["numero_sesiones"] == 2
                assert (workshop["fecha_inicio"], workshop["fecha_fin"]) == (first, second)
                assert workshop["tipo_programa"] == "Taller"
                id_mixed = workshop["id"]
                published = client.get(endpoint + "/proximas", headers=headers(1)).json()["actividades"]
                listing = next(item for item in published if item["id"] == id_mixed)
                assert listing["calendario"] == public_schedule and listing["precio_centavos"] == 15050
                for path in (workshops, f"{workshops}/{id_mixed}/preview"):
                    public_response = client.get(path, headers=headers(1))
                    assert public_response.status_code == 200 and meeting not in public_response.text
                assert client.get(f"{workshops}/{id_mixed}", headers=headers(1)).status_code == 404
                for user in (1, 2):
                    assert client.post(f"{endpoint}/{id_mixed}/solicitudes", headers=headers(user)).status_code == 201
                def approve(user):
                    return client.patch(f"{workshops}/{id_mixed}/requests/{user}", headers=specialist,
                                        json={"accion": "aceptar"})

                with ThreadPoolExecutor(max_workers=2) as pool:
                    approvals = dict(zip((1, 2), pool.map(approve, (1, 2))))
                assert sorted(result.status_code for result in approvals.values()) == [200, 409]
                reserved = next(user for user, result in approvals.items() if result.status_code == 200)
                waiting = 3 - reserved
                reservation = approvals[reserved].json()
                assert reservation["solicitud"] == "Pendiente de pago" and reservation["precio_reservado_centavos"] == 15050
                assert approve(reserved).json() == reservation
                repeated = client.post(f"{endpoint}/{id_mixed}/solicitudes", headers=headers(reserved)).json()
                assert repeated["reserva_pago_hasta"] == reservation["reserva_pago_hasta"]
                catalog = client.get(endpoint + "/proximas", headers=headers(reserved)).json()["actividades"]
                item = next(item for item in catalog if item["id"] == id_mixed)
                assert item["solicitud"] == "Pendiente de pago" and not item["inscrita"] and item["lugares_disponibles"] == 0
                assert client.get(f"{workshops}/{id_mixed}", headers=headers(reserved)).status_code == 404
                pending = client.get(f"{workshops}/{id_mixed}/preview", headers=headers(reserved))
                assert pending.json()["calendario"] == public_schedule and meeting not in pending.text
                detail = client.get(f"{workshops}/{id_mixed}", headers=specialist).json()
                assert [row["id"] for row in detail["reservas_pago"]] == [reserved]
                assert [row["id"] for row in detail["solicitudes"]] == [waiting]
                assert detail["participantes"] == []

                repriced = client.patch(f"{workshops}/{id_mixed}", headers=specialist, json={"precio_centavos": 20000})
                assert repriced.status_code == 200, repriced.text
                assert approve(reserved).json()["precio_reservado_centavos"] == 15050
                with psycopg.connect(**config, dbname=name) as conn:
                    conn.execute("UPDATE taller_inscripcion SET reserva_pago_hasta = now() - interval '1 minute' "
                                 "WHERE id_taller = %s AND id_paciente = %s", (id_mixed, reserved))
                catalog = client.get(endpoint + "/proximas", headers=headers(reserved)).json()["actividades"]
                expired = next(item for item in catalog if item["id"] == id_mixed)
                assert expired["solicitud"] == "Reserva vencida" and expired["lugares_disponibles"] == 1
                renewed = client.post(f"{endpoint}/{id_mixed}/solicitudes", headers=headers(reserved))
                assert renewed.status_code == 201 and renewed.json()["solicitud"] == "Pendiente"
                next_reservation = approve(waiting)
                assert next_reservation.status_code == 200 and next_reservation.json()["precio_reservado_centavos"] == 20000

                payment_path = f"{endpoint}/{id_mixed}/pago"
                upload = payment_path + "/comprobante"
                review = f"{endpoint}/{id_mixed}/pagos/{waiting}"
                example_pdf = b"%PDF-1.7\nComprobante sintetico"
                receipt = ("comprobante.pdf", example_pdf, "application/pdf")
                assert client.get(payment_path, headers=headers(reserved)).status_code == 404
                assert client.post(upload, headers=headers(reserved), files={"archivo": receipt}).status_code == 409
                assert client.post(upload, headers=headers(waiting),
                                   files={"archivo": ("comprobante.pdf", b"texto", "application/pdf")}).status_code == 422
                assert client.patch(review, headers=specialist, json={"accion": "confirmar", "version": 1}).status_code == 409
                first_receipt = client.post(upload, headers=headers(waiting), files={"archivo": receipt})
                assert first_receipt.status_code == 201 and first_receipt.json()["solicitud"] == "Pago en revisión", first_receipt.text
                assert client.post(upload, headers=headers(waiting), files={"archivo": receipt}).status_code == 409
                assert client.get(review + "/comprobante/1", headers=headers(reserved)).status_code == 403
                assert client.get(review + "/comprobante/1", headers=headers(4, "Nutrióloga")).status_code == 404
                assert client.patch(review, headers=headers(4, "Nutrióloga"),
                                    json={"accion": "confirmar", "version": 1}).status_code == 404
                private_file = client.get(review + "/comprobante/1", headers=specialist)
                assert private_file.status_code == 200 and private_file.content == example_pdf
                assert private_file.headers["cache-control"] == "no-store"
                assert client.get(f"{workshops}/{id_mixed}", headers=headers(waiting)).status_code == 404
                with psycopg.connect(**config, dbname=name) as conn:
                    conn.execute("UPDATE taller_inscripcion SET reserva_pago_hasta = now() - interval '1 minute' "
                                 "WHERE id_taller = %s AND id_paciente = %s", (id_mixed, waiting))
                listed = client.get(endpoint + "/proximas", headers=headers(waiting)).json()["actividades"]
                assert next(row for row in listed if row["id"] == id_mixed)["lugares_disponibles"] == 0
                assert approve(reserved).status_code == 409
                change = client.patch(review, headers=specialist, json={
                    "accion": "pedir_otro", "version": 1, "motivo": "El importe no se alcanza a leer.",
                })
                assert change.status_code == 200, change.text
                needs_replacement = client.get(payment_path, headers=headers(waiting)).json()
                assert needs_replacement["solicitud"] == "Requiere otro comprobante" and needs_replacement["motivo"]
                replacement = client.post(upload, headers=headers(waiting), files={"archivo": receipt})
                assert replacement.status_code == 201, replacement.text
                assert client.get(review + "/comprobante/1", headers=specialist).status_code == 404
                assert client.patch(review, headers=specialist, json={"accion": "confirmar", "version": 1}).status_code == 409
                paid = client.patch(review, headers=specialist, json={"accion": "confirmar", "version": 2})
                assert paid.status_code == 200 and paid.json()["solicitud"] == "Aceptada", paid.text
                enrolled_paid = client.get(f"{workshops}/{id_mixed}", headers=headers(waiting))
                assert enrolled_paid.status_code == 200 and enrolled_paid.json()["calendario"][0]["enlace"] == meeting
                assert enrolled_paid.json()["inscritas"] == 1 and enrolled_paid.json()["participantes"] == []
                specialist_detail = client.get(f"{workshops}/{id_mixed}", headers=specialist).json()
                assert specialist_detail["inscritas"] == 1
                assert [row["id"] for row in specialist_detail["participantes"]] == [waiting]
                patient_activities = client.get(workshops, headers=headers(waiting)).json()
                assert next(row for row in patient_activities if row["id"] == id_mixed)["inscrito"]

                free = client.post(workshops, headers=specialist, json={
                    "nombre": "Charla virtual", "tipo_programa": "Conferencia", "modalidad": "En línea",
                    "cupo_maximo": 2, "estado": "Publicado", "precio_centavos": 0,
                    "hora_inicio": "09:30", "enlace": meeting,
                })
                assert free.status_code == 201, free.text
                assert free.json()["precio_centavos"] == 0 and free.json()["enlace"] == meeting
                free_id = free.json()["id"]
                public_free = client.get(f"{workshops}/{free_id}/preview", headers=headers(2)).json()
                assert "enlace" not in public_free and public_free["hora_inicio"] == "09:30:00"
                assert client.post(f"{endpoint}/{free_id}/solicitudes", headers=headers(1)).status_code == 201
                free_approval = client.patch(f"{workshops}/{free_id}/requests/1", headers=specialist, json={"accion": "aceptar"})
                assert free_approval.status_code == 200 and free_approval.json()["solicitud"] == "Aceptada"
                enrolled = client.get(f"{workshops}/{free_id}", headers=headers(1))
                assert enrolled.status_code == 200 and enrolled.json()["enlace"] == meeting

                updated = client.patch(f"{workshops}/{id_mixed}", headers=specialist,
                                       json={"calendario": [{**schedule[1], "modalidad": "En línea"},
                                                            {**schedule[0], "modalidad": "Presencial"}]})
                assert updated.status_code == 200, updated.text
                assert updated.json()["calendario"][0]["modalidad"] == "Presencial"

                proximas = [(datetime.now(ZoneInfo("America/Mazatlan")) + timedelta(hours=hours))
                            for hours in (2, 26)]
                agenda = [{"fecha": fecha.date().isoformat(), "hora": fecha.strftime("%H:%M"),
                           "modalidad": "En línea"} for fecha in proximas]
                curso = client.post(workshops, headers=specialist, json={
                    "nombre": "Curso de recordatorios", "tipo_programa": "Curso", "modalidad": "En línea",
                    "cupo_maximo": 2, "estado": "Publicado", "precio_centavos": 0, "calendario": agenda,
                })
                assert curso.status_code == 201, curso.text
                id_curso = curso.json()["id"]
                for user in (1, 2):
                    assert client.post(f"{endpoint}/{id_curso}/solicitudes", headers=headers(user)).status_code == 201
                assert client.patch(f"{workshops}/{id_curso}/requests/1", headers=specialist,
                                    json={"accion": "aceptar"}).status_code == 200
                with connection() as conn:
                    pendientes = candidatos(conn, taller=id_curso)
                assert len(pendientes) == 1 and pendientes[0]["id_paciente"] == 1
                aviso = mensaje(pendientes[0], "NURA <nura@example.invalid>", "https://nura.example.invalid")
                assert f"/mi-espacio?actividad={id_curso}" in aviso["text"]
                assert "Ver en NURA" in aviso["html"] and "En línea" in aviso["text"]
                assert client.patch(f"{workshops}/{id_curso}", headers=specialist,
                                    json={"estado": "Cerrado"}).status_code == 200
                enviados = []
                assert enviar_pendientes(pendientes, enviados.append) == (0, 0)
                assert client.patch(f"{workshops}/{id_curso}", headers=specialist,
                                    json={"estado": "Publicado"}).status_code == 200
                with ThreadPoolExecutor(max_workers=2) as pool:
                    pruebas = list(pool.map(lambda _: enviar_pendientes(pendientes, enviados.append), range(2)))
                assert sorted(pruebas) == [(0, 0), (1, 0)] and len(enviados) == 1
                with connection() as conn:
                    assert candidatos(conn, taller=id_curso) == []
        with psycopg.connect(**config, dbname=name) as conn:
            assert conn.execute("SELECT count(*) FROM taller_inscripcion WHERE id_taller=10 AND id_paciente=1").fetchone()[0] == 1
        print("OK: catalogo, horarios, precio, privacidad de enlaces, cupo, reservas, privacidad del comprobante, reemplazo, confirmacion del pago y recordatorios.")
    finally:
        assert name.startswith("nura_auth_test_actividades_")
        with psycopg.connect(**config, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))


if __name__ == "__main__":
    run()
