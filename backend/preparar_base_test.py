# -*- coding: utf-8 -*-
"""Prepara una base temporal nura_auth_test_* con el esquema completo para los smoke tests."""
import os
import sys

os.chdir(os.path.dirname(os.path.abspath(__file__)))

NOMBRE_TEST = sys.argv[1] if len(sys.argv) > 1 else "nura_auth_test_perfil"

env = {}
for linea in open(".env", encoding="utf-8").read().splitlines():
    linea = linea.strip()
    if linea and not linea.startswith("#") and "=" in linea:
        clave, valor = linea.split("=", 1)
        env[clave] = valor.strip()

import psycopg

autocommit = psycopg.connect(
    host=env.get("DB_HOST", "127.0.0.1"),
    port=env.get("DB_PORT", "5433"),
    user=env.get("DB_USER", "admin"),
    password=env.get("DB_PASSWORD", ""),
    dbname=env.get("DB_NAME", "auth_db"),
    autocommit=True,
)
autocommit.execute("DROP DATABASE IF EXISTS %s WITH (FORCE)" % NOMBRE_TEST)
autocommit.execute("CREATE DATABASE %s" % NOMBRE_TEST)
autocommit.close()

conn = psycopg.connect(
    host=env.get("DB_HOST", "127.0.0.1"),
    port=env.get("DB_PORT", "5433"),
    user=env.get("DB_USER", "admin"),
    password=env.get("DB_PASSWORD", ""),
    dbname=NOMBRE_TEST,
    autocommit=True,
)

base = open(os.path.join("..", "docker-init", "01-auth_db.sql"), encoding="utf-8").read()
# Quita meta-comandos de psql y el bloque COPY vacío (terminado por "\."),
# porque psycopg no acepta COPY FROM stdin ni comandos con backslash.
sin_psql = "\n".join(
    l for l in base.splitlines()
    if not l.lstrip().startswith("\\") and "COPY " not in l
)
conn.execute(sin_psql)
print("01-auth_db.sql aplicada (sin meta psql)")

for nombre in ["002_google_signin.sql", "003_perfil_usuario.sql", "004_especialistas_admin.sql",
               "005_talleres.sql", "006_talleres_recursos.sql", "007_talleres_ediciones.sql",
               "011_talleres_solicitudes.sql", "012_talleres_fichas.sql", "013_talleres_comentarios.sql",
               "014_talleres_orden.sql", "017_actividades_tipo_cupos.sql", "018_actividades_costo_acceso.sql",
               "019_actividades_reserva_pago.sql", "020_actividades_comprobantes.sql",
                "021_taller_dossier.sql", "025_actividades_fechas_pago.sql", "029_auth_session.sql",
                "030_datos_bancarios_transferencia.sql", "031_fichas_activacion.sql",
                "032_actividades_pago_automatico.sql"]:
    conn.execute(open(os.path.join("migrations", nombre), encoding="utf-8").read())
    print(nombre, "aplicada")

conn.close()
print("ESQUEMA_OK en %s" % NOMBRE_TEST)
