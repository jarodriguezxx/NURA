"""Siembra cuentas de prueba en auth_db.public.usuario con hash Argon2id.

Uso: .\\.venv\\Scripts\\python.exe seed_profesionales.py desde backend/

Lee las credenciales de backend/.env (o variables de entorno). Es idempotente:
si el correo ya existe, actualiza nombre, rol y contrasena; si no existe, lo inserta.
demo123 es una credencial publica de demo local y es mas corta que el minimo de
12 caracteres del POST /registro: el script inserta directo a la base, no por API.
"""
import os
import sys
from pathlib import Path

import psycopg
from argon2 import PasswordHasher
from psycopg.rows import dict_row

ORIGEN = Path(__file__).resolve().parent
BASE_DEFAULT = "auth_db"

CUENTAS = (
    {"correo": "demo@nura.com", "nombre": "Mariana López", "tipo": "Paciente"},
    {"correo": "nutriologa@nura.com", "nombre": "Andrea Ruiz", "tipo": "Nutrióloga"},
    {"correo": "psicologa@nura.com", "nombre": "Valeria Ortiz", "tipo": "Psicóloga"},
)
CONTRASENA_PRUEBA = "demo123"  # Credencial publica local; reemplazar por hashes reales antes de produccion.


def cargar_env():
    """Variables de entorno primero; backend/.env como respaldo (sin sobrescribir)."""
    for linea in (ORIGEN / ".env").read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if linea and not linea.startswith("#") and "=" in linea:
            clave, valor = linea.split("=", 1)
            os.environ.setdefault(clave, valor)
    if not os.getenv("DB_PASSWORD"):
        raise SystemExit("Falta DB_PASSWORD: configura backend/.env o las variables de entorno.")


def sembrar(password_hash):
    configuracion = dict(
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=os.getenv("DB_PORT", "5433"),
        user=os.getenv("DB_USER", "admin"),
        password=os.environ["DB_PASSWORD"],
        dbname=os.getenv("DB_NAME", BASE_DEFAULT),
        connect_timeout=5,
        row_factory=dict_row,
    )
    consulta = """
        INSERT INTO public.usuario (nombre, correo, contrasena, tipo)
        VALUES (%s, %s, %s, %s)
        ON CONFLICT (correo) DO UPDATE
            SET nombre = EXCLUDED.nombre,
                tipo = EXCLUDED.tipo,
                contrasena = EXCLUDED.contrasena
        RETURNING correo, tipo,
                  (xmax = 0) AS nuevo
    """
    with psycopg.connect(**configuracion) as conn:
        for cuenta in CUENTAS:
            fila = conn.execute(
                consulta,
                (cuenta["nombre"], cuenta["correo"].strip().lower(), password_hash, cuenta["tipo"]),
            ).fetchone()
            estado = "insertada" if fila["nuevo"] else "actualizada"
            print(f"  cuenta {estado}: {fila['correo']} ({fila['tipo']})")
        conn.commit()


def main():
    cargar_env()
    diferenciador = PasswordHasher()
    sembrar(diferenciador.hash(CONTRASENA_PRUEBA))
    print(f"Contraseña de prueba para las cuentas: {CONTRASENA_PRUEBA}")
    print("Recuerda: credencial de demo local; no producir en entornos reales.")


if __name__ == "__main__":
    try:
        main()
    except psycopg.OperationalError as error:
        print(f"No se pudo conectar a PostgreSQL: revisa el contenedor y backend/.env. Detalle: {error}", file=sys.stderr)
        raise SystemExit(1)
