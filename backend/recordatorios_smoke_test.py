"""Pruebas sin correos reales en una base nura_auth_test_* desechable."""
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
import secrets
from unittest.mock import patch

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from dotenv import load_dotenv

import recordatorios_actividades as recordatorios

BASE = Path(__file__).resolve().parent


def run():
    load_dotenv(BASE / ".env")
    config = dict(
        host=os.getenv("DB_HOST", "127.0.0.1"), port=os.getenv("DB_PORT", "5433"),
        user=os.getenv("DB_USER", "admin"), password=os.getenv("DB_PASSWORD", ""), connect_timeout=5,
    )
    nombre = "nura_auth_test_recordatorios_" + secrets.token_hex(5)
    with psycopg.connect(**config, dbname="postgres", autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(nombre)))
    try:
        with patch.dict(os.environ, DB_NAME=nombre):
            with recordatorios.connection() as conn:
                conn.execute("""CREATE TABLE usuario(id_usuario bigint PRIMARY KEY, correo text, tipo text);
                    CREATE TABLE taller(id_taller bigint PRIMARY KEY, nombre text, estado text,
                      calendario jsonb NOT NULL DEFAULT '[]', fecha_inicio date, fecha_fin date,
                      hora_inicio time, modalidad text, numero_sesiones integer, tipo_programa text);
                    CREATE TABLE taller_inscripcion(id_taller bigint, id_paciente bigint, estado text,
                      PRIMARY KEY(id_taller,id_paciente));
                    INSERT INTO usuario VALUES (1,'a@example.invalid','Paciente'),(2,'b@example.invalid','Paciente'),
                      (3,'especialista@example.invalid','Nutrióloga');""")
                # Comprobar compatibilidad con el registro enviado de la migración anterior.
                conn.execute("""CREATE TABLE taller_recordatorio(
                    id_taller bigint REFERENCES taller(id_taller), id_paciente bigint REFERENCES usuario(id_usuario),
                    inicio timestamptz, enviado_en timestamptz NOT NULL DEFAULT now(),
                    PRIMARY KEY(id_taller,id_paciente,inicio));""")
                migration = (BASE / "migrations/022_recordatorios_gmail.sql").read_text(encoding="utf-8")
                conn.execute(migration)
                conn.execute(migration)
                fecha = datetime.now(recordatorios.ZONA) + timedelta(hours=5)
                calendario = Jsonb([{"fecha": fecha.date().isoformat(), "hora": fecha.strftime("%H:%M"), "modalidad": "En línea"}])
                for taller, estado, tipo in ((10, "Publicado", "Curso"), (11, "Borrador", "Curso"),
                                             (12, "Cerrado", "Taller"), (13, "Publicado", "Evento")):
                    conn.execute("INSERT INTO taller VALUES(%s,%s,%s,%s,NULL,NULL,NULL,'En línea',1,%s)",
                                 (taller, "Curso <prueba>", estado, calendario, tipo))
                    conn.execute("INSERT INTO taller_inscripcion VALUES(%s,1,'Aceptada')", (taller,))
                conn.execute("INSERT INTO taller_inscripcion VALUES(10,2,'Pendiente'),(10,3,'Aceptada')")
                pendientes = recordatorios.candidatos(conn)
                assert len(pendientes) == 1 and pendientes[0]["id_paciente"] == 1
                sesion = pendientes[0]
                contenido = recordatorios.mensaje(sesion, "nura@example.invalid", "https://nura.example")
                assert "Curso &lt;prueba&gt;" in contenido["html"]
                assert "actividad=10" in contenido["text"]
            entregas = []
            with ThreadPoolExecutor(max_workers=2) as pool:
                resultados = list(pool.map(lambda _: recordatorios.enviar_pendientes([sesion], entregas.append), range(2)))
            assert len(entregas) == 1 and sum(resultado[0] for resultado in resultados) == 1
            with recordatorios.connection() as conn:
                assert not recordatorios.candidatos(conn)
                conn.execute("DELETE FROM taller_recordatorio")
            def fallo(_):
                raise OSError("resultado SMTP incierto")
            assert recordatorios.enviar_pendientes([sesion], fallo) == (0, 1)
            with recordatorios.connection() as conn:
                assert not recordatorios.candidatos(conn)
                assert conn.execute("SELECT estado FROM taller_recordatorio").fetchone()["estado"] == "revision"
                conn.execute("DELETE FROM taller_recordatorio")
                conn.execute("UPDATE taller_inscripcion SET estado='Pendiente' WHERE id_taller=10 AND id_paciente=1")
            assert recordatorios.enviar_pendientes([sesion], entregas.append) == (0, 0)
            assert len(entregas) == 1
            with patch.object(recordatorios.smtplib, "SMTP") as smtp:
                recordatorios.enviar_gmail(contenido, "nura@example.invalid", "solo-prueba", "prueba-estable")
                cliente = smtp.return_value.__enter__.return_value
                cliente.starttls.assert_called_once()
                cliente.login.assert_called_once_with("nura@example.invalid", "solo-prueba")
                enviado = cliente.send_message.call_args.args[0]
                assert enviado["To"] == "a@example.invalid"
                assert enviado["Date"] and enviado["Message-ID"]
                assert enviado.get_body(preferencelist=("plain",)) is not None
                assert enviado.get_body(preferencelist=("html",)) is not None
            print("OK: migración repetible, inscritos confirmados, publicación, zona horaria, escape HTML, concurrencia, errores inciertos y SMTP con TLS.")
    finally:
        with psycopg.connect(**config, dbname="postgres", autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(nombre)))


if __name__ == "__main__":
    run()
