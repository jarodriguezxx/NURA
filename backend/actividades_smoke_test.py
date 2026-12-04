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
            # Activities/resources are shared by Google email: test patients are linked and
            # the linking table exists so the Google-account requirement can be evaluated.
            conn.execute("""CREATE TABLE cuenta_social(id_usuario integer NOT NULL, proveedor text, sujeto_proveedor text);
                INSERT INTO cuenta_social VALUES (1,'google','google-1'), (2,'google','google-2')""")
            conn.execute("""CREATE TABLE especialistas (
                id_especialista integer PRIMARY KEY, id_usuario integer UNIQUE NOT NULL,
                estado boolean NOT NULL DEFAULT true);
                INSERT INTO especialistas VALUES (31,3,true), (32,4,true)""")
            for migration in ("005_talleres.sql", "006_talleres_recursos.sql", "007_talleres_ediciones.sql",
                              "011_talleres_solicitudes.sql", "012_talleres_fichas.sql",
                              "013_talleres_comentarios.sql", "014_talleres_orden.sql", "017_actividades_tipo_cupos.sql",
                              "018_actividades_costo_acceso.sql", "019_actividades_reserva_pago.sql", "020_actividades_comprobantes.sql",
                              "021_taller_dossier.sql", "025_actividades_fechas_pago.sql",
                              "030_datos_bancarios_transferencia.sql", "031_fichas_activacion.sql",
                               "032_actividades_pago_automatico.sql"):
                conn.execute((BASE / "migrations" / migration).read_text(encoding="utf-8"))
            conn.execute(
                "INSERT INTO cuenta_transferencia_especialista (id_especialista,banco,titular,clabe) "
                "VALUES (31,'Banco sintético','Titular sintético','012345678901234567')"
            )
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
                    "reserva_pago_hasta", "precio_reservado_centavos", "fecha_pago_inicio", "fecha_pago_fin"}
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
                calendar_path = f"{endpoint}/calendario?desde={first}&hasta={second}"

                def activity_sessions(session):
                    response = client.get(calendar_path, headers=session)
                    assert response.status_code == 200, response.text
                    return [row for row in response.json()["sesiones"] if row["id_actividad"] == id_mixed]

                assert client.get(calendar_path).status_code == 401
                assert client.get(endpoint + "/calendario?desde=2030-01-01&hasta=2030-03-01",
                                  headers=specialist).status_code == 422
                assert [row["fecha"] for row in activity_sessions(specialist)] == [first, second]
                assert activity_sessions(specialist)[0]["enlace"] == meeting
                assert not activity_sessions(headers(1))
                assert not activity_sessions(headers(2))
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
                assert not activity_sessions(headers(reserved))
                assert not activity_sessions(headers(waiting))
                reservation = approvals[reserved].json()
                assert reservation["solicitud"] == "Pendiente de pago" and reservation["precio_reservado_centavos"] == 15050
                with psycopg.connect(**config, dbname=name) as conn:
                    conn.execute("UPDATE cuenta_transferencia_especialista SET banco='Banco actualizado', "
                                 "titular='Titular actualizado', clabe='987654321098765432', "
                                 "actualizada_en=statement_timestamp() WHERE id_especialista=31")
                payment = client.get(f"{endpoint}/{id_mixed}/pago", headers=headers(reserved))
                assert payment.status_code == 200 and payment.json()["transferencia"]["banco"] == "Banco sintético"
                assert payment.json()["transferencia"]["datos_cambiaron"]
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
                next_payment = client.get(f"{endpoint}/{id_mixed}/pago", headers=headers(waiting))
                assert next_payment.status_code == 200
                assert next_payment.json()["transferencia"]["banco"] == "Banco actualizado"
                assert not next_payment.json()["transferencia"]["datos_cambiaron"]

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
                assert [row["fecha"] for row in activity_sessions(headers(waiting))] == [first, second]
                assert activity_sessions(headers(waiting))[0]["enlace"] == meeting
                assert not activity_sessions(headers(reserved))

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
                assert enrolled.json()["confirmacion_automatica"] is False

                # Revision manual obligatoria, incluso frente a clientes y datos antiguos.
                automatico = client.post(workshops, headers=specialist, json={
                    "nombre": "Taller de pago automático", "tipo_programa": "Taller",
                    "modalidad": "En línea", "estado": "Publicado", "cupo_maximo": 2,
                    "precio_centavos": 10000, "confirmacion_automatica": True,
                    "hora_inicio": "10:00", "enlace": meeting,
                })
                assert automatico.status_code == 201, automatico.text
                assert automatico.json()["confirmacion_automatica"] is False
                id_auto = automatico.json()["id"]
                # Una actividad gratuita nunca conserva el interruptor activo.
                sin_costo = client.patch(f"{workshops}/{id_auto}", headers=specialist, json={"precio_centavos": 0})
                assert sin_costo.status_code == 200 and sin_costo.json()["confirmacion_automatica"] is False
                reactivado = client.patch(f"{workshops}/{id_auto}", headers=specialist,
                                          json={"precio_centavos": 10000, "confirmacion_automatica": True})
                assert reactivado.status_code == 200 and reactivado.json()["confirmacion_automatica"] is False
                # Simular un registro legado: no debe conceder acceso al subir.
                with psycopg.connect(**config, dbname=name) as legacy:
                    legacy.execute("UPDATE taller SET confirmacion_automatica=true WHERE id_taller=%s", (id_auto,))
                assert client.post(f"{endpoint}/{id_auto}/solicitudes", headers=headers(1)).status_code == 201
                auto_reserva = client.patch(f"{workshops}/{id_auto}/requests/1", headers=specialist,
                                            json={"accion": "aceptar"})
                assert auto_reserva.status_code == 200 and auto_reserva.json()["solicitud"] == "Pendiente de pago"
                auto_pago = f"{endpoint}/{id_auto}/pago"
                assert client.get(auto_pago, headers=headers(1)).json()["confirmacion_automatica"] is False
                auto_subida = client.post(auto_pago + "/comprobante", headers=headers(1),
                                          files={"archivo": ("comprobante.pdf", example_pdf, "application/pdf")})
                assert auto_subida.status_code == 201, auto_subida.text
                assert auto_subida.json()["solicitud"] == "Pago en revisión"
                assert auto_subida.json()["comprobante_estado"] == "revision"
                assert client.get(f"{workshops}/{id_auto}", headers=headers(1)).status_code == 404
                auto_detalle = client.get(f"{workshops}/{id_auto}", headers=specialist).json()
                assert auto_detalle["participantes"] == []
                assert [row["id"] for row in auto_detalle["reservas_pago"]] == [1]
                assert auto_detalle["reservas_pago"][0]["comprobante_pendiente"] is True
                ruta_auto = f"{endpoint}/{id_auto}/pagos/1"
                assert client.get(ruta_auto + "/comprobante/1", headers=specialist).status_code == 200
                auto_listado = next(row for row in client.get(workshops, headers=specialist).json()
                                    if row["id"] == id_auto)
                assert auto_listado["comprobantes_pendientes"] == 1
                # Pedir otro comprobante devuelve la inscripción a pendiente y permite resubir.
                auto_otro = client.patch(ruta_auto, headers=specialist,
                                         json={"accion": "pedir_otro", "version": 1, "motivo": "No se lee el total."})
                assert auto_otro.status_code == 200 and auto_otro.json()["solicitud"] == "Requiere otro comprobante"
                assert client.get(ruta_auto + "/comprobante/1", headers=specialist).status_code == 404
                auto_reposicion = client.post(auto_pago + "/comprobante", headers=headers(1),
                                              files={"archivo": ("comprobante.pdf", example_pdf, "application/pdf")})
                assert auto_reposicion.status_code == 201 and auto_reposicion.json()["solicitud"] == "Pago en revisión"
                assert client.get(f"{workshops}/{id_auto}", headers=headers(1)).status_code == 404
                assert client.patch(ruta_auto, headers=specialist,
                                    json={"accion": "confirmar", "version": 2}).json()["solicitud"] == "Aceptada"
                estado_confirmado = client.get(auto_pago, headers=headers(1)).json()
                assert estado_confirmado["solicitud"] == "Aceptada"
                assert estado_confirmado["comprobante_estado"] == "confirmado"
                assert client.get(f"{workshops}/{id_auto}", headers=headers(1)).status_code == 200

                from pruebas_fechas_pago import verificar_fechas_pago
                verificar_fechas_pago(client, headers, specialist, workshops, endpoint, config, name)

                updated = client.patch(f"{workshops}/{id_mixed}", headers=specialist,
                                       json={"calendario": [{**schedule[1], "modalidad": "En línea"},
                                                            {**schedule[0], "modalidad": "Presencial"}]})
                assert updated.status_code == 200, updated.text
                assert updated.json()["calendario"][0]["modalidad"] == "Presencial"
        with psycopg.connect(**config, dbname=name) as conn:
            assert conn.execute("SELECT count(*) FROM taller_inscripcion WHERE id_taller=10 AND id_paciente=1").fetchone()[0] == 1
        print("OK: catalogo, horarios, precio, privacidad de enlaces, cupo, reservas, privacidad del comprobante, reemplazo y confirmacion del pago.")
    finally:
        assert name.startswith("nura_auth_test_actividades_")
        with psycopg.connect(**config, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))


if __name__ == "__main__":
    run()
