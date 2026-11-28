"""Integración opcional: contenedor PostgreSQL temporal, sin volúmenes del proyecto."""
import os
import socket
import subprocess
import time
import unittest
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[3]
KEY = "clave-sintetica-solo-pruebas-aisladas-32"
PASSWORD = "clave-temporal-pruebas"


def sin_directivas(texto):
    return "\n".join(line for line in texto.splitlines()
                     if not line.lstrip().startswith("\\") and not line.startswith("COPY "))


class PostgreSQLIntegration(unittest.TestCase):
    def test_real_databases(self):
        name = "nura-agenda-test-" + uuid.uuid4().hex[:12]
        container = None
        env_patch = patch.dict(os.environ)
        env_patch.start()
        try:
            container = subprocess.check_output([
                "docker", "run", "-d", "--name", name,
                "-e", "POSTGRES_USER=admin", "-e", f"POSTGRES_PASSWORD={PASSWORD}",
                "-p", "127.0.0.1::5432", "postgres:18.6",
            ], text=True).strip()
            port_output = subprocess.check_output(["docker", "port", container, "5432/tcp"], text=True).strip()
            port = int(port_output.rsplit(":", 1)[1])
            config = dict(host="127.0.0.1", port=port, user="admin", password=PASSWORD)
            for attempt in range(60):
                try:
                    with psycopg.connect(dbname="postgres", connect_timeout=1, **config, autocommit=True) as conn:
                        for db in ("nura_auth_test_isolated", "nura_schedule_test_isolated",
                                   "nura_patients_test_isolated", "nura_schedule_test_nueva",
                                   "nura_patients_test_dup", "nura_schedule_test_solape"):
                            conn.execute(sql.SQL("CREATE DATABASE {} ").format(sql.Identifier(db)))
                    break
                except (psycopg.OperationalError, socket.error):
                    if attempt == 59:
                        raise
                    time.sleep(0.5)

            with psycopg.connect(dbname="nura_auth_test_isolated", **config) as conn:
                conn.execute("CREATE TABLE public.usuario (id_usuario integer PRIMARY KEY, "
                             "tipo text NOT NULL, nombre varchar(120) NOT NULL, correo varchar(100) NOT NULL)")
                conn.execute((ROOT / "backend/migrations/004_especialistas_admin.sql").read_text(encoding="utf-8"))
                conn.execute("INSERT INTO public.usuario VALUES "
                             "(7, 'Nutrióloga', 'Dra. Siete', 'siete@example.test'), "
                             "(8, 'Paciente', 'Paciente Ocho', 'ocho@example.test'), "
                             "(9, 'Psicóloga', 'Dra. Nueve', 'nueve@example.test')")
                conn.execute("INSERT INTO public.especialistas (id_especialista, id_usuario, estado) "
                             "VALUES (31, 7, true), (32, 9, true)")
                conn.execute("""
                    CREATE TABLE public.cuenta_transferencia_especialista (
                        id_especialista integer PRIMARY KEY,
                        banco varchar(100) NOT NULL DEFAULT '',
                        titular varchar(120) NOT NULL DEFAULT '',
                        clabe varchar(18) NOT NULL DEFAULT '',
                        actualizada_en timestamptz NOT NULL DEFAULT statement_timestamp()
                    )
                """)
                conn.execute("""
                    INSERT INTO public.cuenta_transferencia_especialista
                        (id_especialista, banco, titular, clabe)
                    VALUES (31, 'Banco sintético', 'Titular sintético', '012345678901234567')
                """)
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                schema = (ROOT / "docker-init/04-schedule_db.sql").read_text(encoding="utf-8")
                conn.execute("\n".join(line for line in schema.splitlines() if not line.startswith("\\connect")))
                conn.execute("INSERT INTO public.excepcion_disponibilidad (id_especialista,fecha,disponible) "
                             "VALUES (999,'2026-01-01',false)")
                conn.execute((ROOT / "backend/migrations/005_schedule_franjas.sql").read_text(encoding="utf-8"))
                self.assertEqual(conn.execute("SELECT count(*) FROM public.excepcion_disponibilidad "
                                              "WHERE id_especialista=999").fetchone()[0], 1)
                conn.execute((ROOT / "backend/migrations/007_citas_reserva.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/011_schedule_consultorio.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/012_schedule_solicitudes.sql").read_text(encoding="utf-8"))
                conn.execute("""
                    INSERT INTO public.franja_disponibilidad
                        (id_especialista,fecha,hora_inicio,hora_fin,zona_horaria,inicio_utc,fin_utc,
                         duracion_minutos,modalidades)
                    VALUES
                        (999,'2033-01-01','09:00','10:00','UTC','2033-01-01T09:00Z','2033-01-01T10:00Z',60,NULL),
                        (999,'2033-01-01','10:00','11:00','UTC','2033-01-01T10:00Z','2033-01-01T11:00Z',60,ARRAY['virtual'])
                """)
                conn.execute((ROOT / "backend/migrations/013_schedule_franjas_reservables.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/014_schedule_contrapropuestas.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/015_schedule_retiros_meet.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/016_schedule_reagendas.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/017_schedule_reagenda_virtual.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/018_schedule_cambios_franja.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/019_schedule_pagos.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/020_schedule_meet_fallido.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/024_schedule_avisos.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/025_schedule_datos_bancarios.sql").read_text(encoding="utf-8"))
                conn.execute((ROOT / "backend/migrations/030_schedule_aceptacion_pago.sql").read_text(encoding="utf-8"))
                conn.execute("INSERT INTO public.tarifa_especialista (id_especialista, precio_centavos) "
                             "VALUES (31,0),(32,0)")
                test_rows = conn.execute("SELECT reservable FROM public.franja_disponibilidad "
                                         "WHERE id_especialista=999 ORDER BY hora_inicio").fetchall()
                self.assertEqual(test_rows, [(False,), (True,)])

            # Instalación nueva: 08 + 10 deben dejar el mismo esquema que 005 + 007.
            with psycopg.connect(dbname="nura_schedule_test_nueva", **config) as conn:
                schema = (ROOT / "docker-init/04-schedule_db.sql").read_text(encoding="utf-8")
                conn.execute("\n".join(line for line in schema.splitlines() if not line.startswith("\\connect")))
                for archivo in ("docker-init/08-schedule_franjas.sql", "docker-init/10-citas_reserva.sql",
                                "docker-init/14-schedule_consultorio.sql", "docker-init/15-schedule_solicitudes.sql",
                                "docker-init/16-schedule_franjas_reservables.sql", "docker-init/17-schedule_contrapropuestas.sql",
                                 "docker-init/18-schedule_retiros_meet.sql", "docker-init/19-schedule_reagendas.sql",
                                 "docker-init/20-schedule_reagenda_virtual.sql", "docker-init/21-schedule_cambios_franja.sql",
                                 "docker-init/22-schedule_pagos.sql", "docker-init/23-schedule_meet_fallido.sql", "docker-init/27-schedule-avisos.sql", "docker-init/33-schedule-aceptacion-pago.sql"):
                    schema = (ROOT / archivo).read_text(encoding="utf-8")
                    conn.execute("\n".join(line for line in schema.splitlines() if not line.startswith("\\connect")))
                self.assertIsNotNone(conn.execute(
                    "SELECT to_regclass('public.franja_disponibilidad')").fetchone()[0])
                nueva = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                     "WHERE conrelid='public.franja_disponibilidad'::regclass "
                                     "ORDER BY conname").fetchall()
                nueva_citas = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                           "WHERE conrelid='public.cita'::regclass ORDER BY conname").fetchall()
                nuevo_consultorio = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                                 "WHERE conrelid='public.consultorio_especialista'::regclass "
                                                 "ORDER BY conname").fetchall()
                nueva_propuesta = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                               "WHERE conrelid='public.contrapropuesta_cita'::regclass "
                                               "ORDER BY conname").fetchall()
                nuevo_retiro = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                            "WHERE conrelid='public.retiro_evento_meet'::regclass "
                                            "ORDER BY conname").fetchall()
                nueva_reagenda = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                               "WHERE conrelid='public.reagenda_cita'::regclass "
                                               "ORDER BY conname").fetchall()
                self.assertIsNotNone(conn.execute("SELECT to_regclass('public.uq_reagenda_pendiente')").fetchone()[0])
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                migrada = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                       "WHERE conrelid='public.franja_disponibilidad'::regclass "
                                       "ORDER BY conname").fetchall()
                migrada_citas = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                             "WHERE conrelid='public.cita'::regclass "
                                             "ORDER BY conname").fetchall()
                self.assertEqual(migrada, nueva)
                self.assertEqual(migrada_citas, nueva_citas)
                migrado_consultorio = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                                   "WHERE conrelid='public.consultorio_especialista'::regclass "
                                                   "ORDER BY conname").fetchall()
                self.assertEqual(migrado_consultorio, nuevo_consultorio)
                migrada_propuesta = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                                 "WHERE conrelid='public.contrapropuesta_cita'::regclass "
                                                 "ORDER BY conname").fetchall()
                self.assertEqual(migrada_propuesta, nueva_propuesta)
                migrado_retiro = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                              "WHERE conrelid='public.retiro_evento_meet'::regclass "
                                              "ORDER BY conname").fetchall()
                self.assertEqual(migrado_retiro, nuevo_retiro)
                migrada_reagenda = conn.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                                                "WHERE conrelid='public.reagenda_cita'::regclass "
                                                "ORDER BY conname").fetchall()
                self.assertEqual(migrada_reagenda, nueva_reagenda)
                self.assertIsNotNone(conn.execute("SELECT to_regclass('public.uq_reagenda_pendiente')").fetchone()[0])
                with self.assertRaises(psycopg.errors.CheckViolation), conn.transaction():
                    conn.execute("INSERT INTO public.consultorio_especialista VALUES (31, ' ', 'Calle 1')")

            # Migración 006: se detiene sin elegir ni borrar vínculos duplicados.
            with psycopg.connect(dbname="nura_patients_test_dup", **config) as conn:
                schema = (ROOT / "docker-init/02-patients_db.sql").read_text(encoding="utf-8")
                conn.execute(sin_directivas(schema))
                conn.execute("INSERT INTO public.paciente (id_paciente, id_usuario, nombre) "
                             "OVERRIDING SYSTEM VALUE VALUES (91, 90, 'Duplicado A'), (92, 90, 'Duplicado B')")
                conn.commit()
                with self.assertRaises(psycopg.errors.RaiseException):
                    conn.execute((ROOT / "backend/migrations/006_patient_usuario_unico.sql").read_text(encoding="utf-8"))
                conn.rollback()
                self.assertEqual(conn.execute("SELECT count(*) FROM public.paciente "
                                              "WHERE id_usuario=90").fetchone()[0], 2)

            # Migración 007: se detiene sin modificar citas vigentes solapadas.
            with psycopg.connect(dbname="nura_schedule_test_solape", **config) as conn:
                schema = (ROOT / "docker-init/04-schedule_db.sql").read_text(encoding="utf-8")
                conn.execute("\n".join(line for line in schema.splitlines() if not line.startswith("\\connect")))
                conn.execute("""
                    INSERT INTO public.cita (id_paciente,id_especialista,fecha_inicio,fecha_fin,
                                             modalidad,estado,ubicacion)
                    VALUES (1,31,'2030-01-01T15:00:00Z','2030-01-01T16:00:00Z','presencial','confirmada','Prueba'),
                           (2,31,'2030-01-01T15:30:00Z','2030-01-01T16:30:00Z','presencial','confirmada','Prueba')
                """)
                conn.commit()
                with self.assertRaises(psycopg.errors.RaiseException):
                    conn.execute((ROOT / "backend/migrations/007_citas_reserva.sql").read_text(encoding="utf-8"))
                conn.rollback()
                self.assertEqual(conn.execute("SELECT count(*) FROM public.cita").fetchone()[0], 2)

            with psycopg.connect(dbname="nura_patients_test_isolated", **config) as conn:
                schema = (ROOT / "docker-init/02-patients_db.sql").read_text(encoding="utf-8")
                conn.execute(sin_directivas(schema))
                conn.execute("INSERT INTO public.paciente (id_paciente, id_usuario, nombre) "
                             "OVERRIDING SYSTEM VALUE VALUES (83, 8, 'Prueba')")
                conn.execute((ROOT / "backend/migrations/006_patient_usuario_unico.sql").read_text(encoding="utf-8"))

            os.environ.update(DB_USER="admin", DB_PASSWORD=PASSWORD, DB_HOST="127.0.0.1", DB_PORT=str(port),
                              DB_NAME="nura_schedule_test_isolated", AUTH_DB_NAME="nura_auth_test_isolated",
                              PATIENTS_DB_NAME="nura_patients_test_isolated", JWT_SECRET=KEY)
            import jwt
            from fastapi import Depends, FastAPI
            from fastapi.testclient import TestClient
            from app.main import app
            from app.citas import reloj_aceptacion, reloj_solicitud
            from app.security import Patient, patient_identity
            from app.horarios import instante_actual
            from app.database import get_db, get_auth_db, get_patients_db
            from sqlalchemy.engine import URL
            from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

            # No reutilizar engines importados previamente por otros tests: podrían
            # apuntar a bases locales. Cada dependencia apunta al contenedor propio.
            engines = [create_async_engine(URL.create("postgresql+asyncpg", username="admin", password=PASSWORD,
                       host="127.0.0.1", port=port, database=dbname)) for dbname in (
                       "nura_schedule_test_isolated", "nura_auth_test_isolated", "nura_patients_test_isolated")]
            ahora = datetime(2029, 1, 1, tzinfo=timezone.utc)

            def dependency(engine):
                sessions = async_sessionmaker(bind=engine, expire_on_commit=False)

                async def get_session():
                    async with sessions() as session:
                        yield session

                return get_session

            @asynccontextmanager
            async def lifespan(_app):
                try:
                    yield
                finally:
                    for engine in engines:
                        await engine.dispose()

            def headers(user, role):
                jwt_value = jwt.encode({"sub": str(user), "rol": role,
                                        "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
                                       KEY, algorithm="HS256")
                return {"Authorization": "Bearer " + jwt_value}

            test_app = FastAPI(lifespan=lifespan)
            test_app.include_router(app.router)
            for get_session, engine in zip((get_db, get_auth_db, get_patients_db), engines):
                test_app.dependency_overrides[get_session] = dependency(engine)
            test_app.dependency_overrides[instante_actual] = lambda: ahora
            test_app.dependency_overrides[reloj_solicitud] = lambda: lambda: ahora
            test_app.dependency_overrides[reloj_aceptacion] = lambda: lambda: ahora

            @test_app.get("/test-identity")
            async def identity_route(identity: Patient = Depends(patient_identity)):
                return {"user_id": identity.user_id, "patient_id": identity.patient_id}

            body = {"id_especialista": 31, "fecha_inicio": "2026-01-01", "fecha_fin": "2026-12-31",
                    "dia_semana": 1, "hora_inicio": "09:00", "hora_fin": "10:00", "duracion_minutos": 60}
            with TestClient(test_app) as client:
                consultorio = "/api/agenda/consultorio"
                self.assertEqual(client.get(consultorio).status_code, 401)
                self.assertEqual(client.get(consultorio, headers=headers(8, "Paciente")).status_code, 403)
                self.assertIsNone(client.get(consultorio, headers=headers(7, "Nutrióloga")).json()["consultorio"])
                datos_consultorio = {"ubicacion": "Consultorio sintético", "direccion": "Calle sintética 1"}
                self.assertEqual(client.put(consultorio, json=datos_consultorio,
                                            headers=headers(7, "Nutrióloga")).status_code, 200)
                self.assertEqual(client.get(consultorio, headers=headers(7, "Nutrióloga")).json(),
                                 {"consultorio": datos_consultorio})
                self.assertIsNone(client.get(consultorio, headers=headers(9, "Psicóloga")).json()["consultorio"])
                actualizados = {"ubicacion": "Otro consultorio", "direccion": "Calle sintética 2"}
                self.assertEqual(client.put(consultorio, json=actualizados,
                                            headers=headers(7, "Nutrióloga")).status_code, 200)
                self.assertEqual(client.get(consultorio, headers=headers(7, "Nutrióloga")).json(),
                                 {"consultorio": actualizados})
                franja_temprana = {"tipo": "fecha", "fecha": "2029-01-01", "zona_horaria": "UTC",
                                   "franjas": [{"hora_inicio": "01:00", "hora_fin": "04:00",
                                                "duracion_minutos": 60, "modalidades": ["virtual"]}]}
                response = client.post("/api/agenda/franjas", json=franja_temprana,
                                       headers=headers(7, "Nutrióloga"))
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["guardadas"], 1)
                horarios = client.get("/api/agenda/horarios", headers=headers(8, "Paciente"), params={
                    "id_especialista": 31, "fecha_inicio": "2029-01-01", "fecha_fin": "2029-01-01",
                    "zona_horaria": "UTC"})
                self.assertEqual(horarios.status_code, 200, horarios.text)
                self.assertEqual([datetime.fromisoformat(h["inicio_utc"]) for h in horarios.json()["horarios"]],
                                 [datetime(2029, 1, 1, hour, tzinfo=timezone.utc) for hour in (2, 3)])
                solicitud = {"id_especialista": 31, "inicio_utc": "2029-01-01T01:00:00Z",
                             "modalidad": "virtual", "zona_horaria": "UTC"}
                self.assertEqual(client.post("/api/agenda/citas", json=solicitud,
                                             headers=headers(8, "Paciente")).status_code, 409)
                solicitud["inicio_utc"] = "2029-01-01T02:00:00Z"
                cita_temprana = client.post("/api/agenda/citas", json=solicitud,
                                            headers=headers(8, "Paciente"))
                self.assertEqual(cita_temprana.status_code, 201)
                # Datos de esta prueba dentro del contenedor desechable; no se llamó a Google.
                with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                    conn.execute("DELETE FROM public.cita WHERE id_cita = %s", (cita_temprana.json()["id_cita"],))
                    conn.execute("DELETE FROM public.franja_disponibilidad WHERE id_franja = %s",
                                 (cita_temprana.json()["id_franja"],))
                self.assertEqual(client.post("/api/agenda/disponibilidad", json=body).status_code, 401)
                self.assertEqual(client.post("/api/agenda/disponibilidad", json=body,
                                             headers=headers(8, "Paciente")).status_code, 403)
                response = client.post("/api/agenda/disponibilidad", json=body, headers=headers(7, "Nutrióloga"))
                self.assertEqual(response.status_code, 201, response.text)
                response = client.get("/api/agenda/disponibilidad/31", headers=headers(7, "Nutrióloga"))
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(len(response.json()), 1)
                self.assertEqual(client.get("/api/agenda/disponibilidad/32",
                                            headers=headers(7, "Nutrióloga")).status_code, 403)

                exceptions = "/api/agenda/excepciones"
                blocked = {"fecha": "2026-01-05", "disponible": False}
                special = {"fecha": "2026-01-06", "disponible": True,
                           "hora_inicio": "10:00", "hora_fin": "12:00"}
                self.assertEqual(client.post(exceptions, json=blocked).status_code, 401)
                self.assertEqual(client.post(exceptions, json=blocked,
                                             headers=headers(8, "Paciente")).status_code, 403)
                self.assertEqual(client.post(exceptions, json=blocked,
                                             headers=headers(7, "Nutrióloga")).status_code, 201)
                self.assertEqual(client.post(exceptions, json=blocked,
                                             headers=headers(7, "Nutrióloga")).status_code, 409)
                self.assertEqual(client.post(exceptions, json=special,
                                             headers=headers(7, "Nutrióloga")).status_code, 201)
                self.assertEqual(client.post(exceptions, json=blocked,
                                             headers=headers(9, "Psicóloga")).status_code, 201)
                rows = client.get(exceptions, headers=headers(7, "Nutrióloga"))
                self.assertEqual(rows.status_code, 200)
                self.assertEqual([row["fecha"] for row in rows.json()], ["2026-01-05", "2026-01-06"])
                rows = client.get(exceptions, headers=headers(9, "Psicóloga"))
                self.assertEqual(len(rows.json()), 1)
                self.assertEqual(rows.json()[0]["fecha"], "2026-01-05")

                token_google_real = os.environ.get("NURA_GOOGLE_REAL_TEST_TOKEN")
                if token_google_real:
                    from test.prueba_reagenda_google_real import verificar_reagenda_google_real
                    verificar_reagenda_google_real(self, client, config, headers, test_app, token_google_real)

                from test.pruebas_franjas_postgres import verificar_franjas
                verificar_franjas(self, client, config, headers)

                from test.pruebas_horarios_postgres import verificar_horarios
                verificar_horarios(self, client, config, headers, test_app)

                from test.pruebas_citas_postgres import verificar_citas
                verificar_citas(self, client, config, headers, ahora)

                from test.pruebas_cancelacion_postgres import verificar_cancelaciones
                verificar_cancelaciones(self, client, config, headers, test_app)

                from test.pruebas_solicitudes_postgres import verificar_solicitudes
                verificar_solicitudes(self, config)

                from test.pruebas_aceptacion_postgres import verificar_aceptacion
                verificar_aceptacion(self, client, config, headers, test_app)

                from test.pruebas_flujo_solicitudes_postgres import verificar_flujo
                verificar_flujo(self, client, config, headers, test_app)

                from test.pruebas_contrapropuestas_postgres import verificar_contrapropuestas
                verificar_contrapropuestas(self, client, config, headers, test_app)

                from test.pruebas_retiros_meet_postgres import verificar_retiros
                verificar_retiros(self, config)

                from test.pruebas_carrera_meet_postgres import verificar_carrera_meet
                verificar_carrera_meet(self, client, config, headers, test_app)

                from test.pruebas_reagendas_postgres import verificar_reagendas
                verificar_reagendas(self, client, config, headers, test_app)

                from test.pruebas_reagendas_virtuales_postgres import verificar_reagendas_virtuales
                verificar_reagendas_virtuales(self, client, config, headers, test_app)

                from test.pruebas_cambios_franja_postgres import verificar_cambios_franja
                verificar_cambios_franja(self, client, config, headers, test_app)

                from test.pruebas_pagos_postgres import verificar_pagos
                verificar_pagos(self, client, config, headers, test_app)

                from test.pruebas_franjas_postgres import verificar_eliminacion_franjas
                verificar_eliminacion_franjas(self, client, config, headers)

                from test.pruebas_avisos_postgres import verificar_avisos
                verificar_avisos(self, client, config, headers)

                from test.pruebas_citas_postgres import verificar_visibilidad_profesional
                verificar_visibilidad_profesional(self, client, config, headers)

                response = client.get("/test-identity", headers=headers(8, "Paciente"))
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json(), {"user_id": 8, "patient_id": 83})
                self.assertEqual(client.get("/test-identity", headers=headers(7, "Nutrióloga")).status_code, 403)

                # Duplicados: fail-closed aunque la restricción se haya retirado por fuera.
                with psycopg.connect(dbname="nura_patients_test_isolated", **config) as conn:
                    conn.execute("ALTER TABLE public.paciente DROP CONSTRAINT uq_paciente_usuario")
                    conn.execute("INSERT INTO public.paciente (id_paciente, id_usuario, nombre) "
                                 "OVERRIDING SYSTEM VALUE VALUES (84, 8, 'Prueba')")
                self.assertEqual(client.get("/test-identity", headers=headers(8, "Paciente")).status_code, 409)
                with psycopg.connect(dbname="nura_patients_test_isolated", **config) as conn:
                    conn.execute("DELETE FROM public.paciente WHERE id_paciente = 84")
                    conn.execute("ALTER TABLE public.paciente "
                                 "ADD CONSTRAINT uq_paciente_usuario UNIQUE (id_usuario)")
                self.assertEqual(client.get("/test-identity", headers=headers(8, "Paciente")).status_code, 200)
        finally:
            env_patch.stop()
            if container:
                subprocess.run(["docker", "rm", "-f", "-v", container], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    unittest.main()
