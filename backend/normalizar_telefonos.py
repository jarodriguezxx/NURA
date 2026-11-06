# -*- coding: utf-8 -*-
"""Normaliza teléfonos guardados con formato antiguo (+52/separadores) a 10 dígitos en auth_db."""
import os
import re

os.chdir(os.path.dirname(os.path.abspath(__file__)))
env = {}
for linea in open(".env", encoding="utf-8").read().splitlines():
    linea = linea.strip()
    if linea and not linea.startswith("#") and "=" in linea:
        clave, valor = linea.split("=", 1)
        env[clave] = valor.strip()

import psycopg

conn = psycopg.connect(host=env.get("DB_HOST", "127.0.0.1"), port=env.get("DB_PORT", "5433"),
                       user=env.get("DB_USER", "admin"), password=env.get("DB_PASSWORD", ""),
                       dbname=env.get("DB_NAME", "auth_db"), row_factory=psycopg.rows.dict_row)

def normalizar(valor):
    if valor is None:
        return None
    digitos = re.sub(r"\D", "", valor)
    if len(digitos) == 12 and digitos.startswith("52"):
        digitos = digitos[2:]
    return digitos if len(digitos) == 10 else None

for tabla, columna in [("public.usuario", "telefono"), ("public.especialistas", "telefono")]:
    filas = conn.execute(f"SELECT DISTINCT {columna} AS telefono FROM {tabla} WHERE {columna} <> ''").fetchall()
    for fila in filas:
        nuevo = normalizar(fila["telefono"])
        if nuevo and nuevo != fila["telefono"]:
            conn.execute(f"UPDATE {tabla} SET {columna} = %s WHERE {columna} = %s", (nuevo, fila["telefono"]))
            print(f"  {tabla}: '{fila['telefono']}' → '{nuevo}'")
conn.commit()
conn.close()
print("NORMALIZACION_OK")
