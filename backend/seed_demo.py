"""Create the public specialist demo account in a local PostgreSQL database.
Run manually: python seed_demo.py --local-demo. Never runs on application startup.
"""
import argparse
import os
from pathlib import Path

import psycopg
from argon2 import PasswordHasher
from dotenv import load_dotenv

DEMO_EMAIL = "nutriologa@nura.com"
DEMO_NAME = "Andrea Ruiz"
DEMO_ROLE = "Nutrióloga"
DEMO_PASSWORD = "demo123"  # Intentionally public, only for local demonstration.
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def settings():
    load_dotenv(Path(__file__).with_name(".env"))
    host = os.getenv("DB_HOST", "127.0.0.1").strip()
    if host.lower() not in LOCAL_HOSTS:
        raise ValueError("Este script solo permite PostgreSQL local. No se crearon cuentas.")
    if not os.getenv("DB_PASSWORD"):
        raise ValueError("Configura DB_PASSWORD en backend/.env antes de continuar.")
    return {"host": host, "port": os.getenv("DB_PORT", "5433"),
            "user": os.getenv("DB_USER", "admin"), "password": os.environ["DB_PASSWORD"],
            "dbname": os.getenv("DB_NAME", "auth_db"), "connect_timeout": 5}


def seed_demo_account(conn):
    """Return True only on insertion. Never change any existing user or password."""
    existing = conn.execute("SELECT 1 FROM public.usuario WHERE lower(correo) = %s", (DEMO_EMAIL,)).fetchone()
    if existing:
        return False
    password_hash = PasswordHasher().hash(DEMO_PASSWORD)
    row = conn.execute(
        "INSERT INTO public.usuario (nombre, correo, contrasena, tipo) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id_usuario",
        (DEMO_NAME, DEMO_EMAIL, password_hash, DEMO_ROLE),
    ).fetchone()
    return row is not None


def main(argv=None):
    parser = argparse.ArgumentParser(description="Crear la cuenta pública de nutrióloga para demostraciones locales de NURA.")
    parser.add_argument("--local-demo", action="store_true", required=True,
                        help="Confirma que deseas crear una cuenta local con credenciales públicas de prueba.")
    parser.parse_args(argv)
    try:
        with psycopg.connect(**settings()) as conn:
            created = seed_demo_account(conn)
    except ValueError as failure:
        print(str(failure))
        return 1
    except psycopg.Error:
        print("No se pudo preparar la cuenta. Revisa PostgreSQL, backend/.env y la tabla usuario. No se modificaron cuentas existentes.")
        return 1
    if created:
        print("Cuenta local creada: nutriologa@nura.com | contraseña de prueba: demo123 | rol: Nutrióloga.")
    else:
        print("El correo ya existe. No se cambiaron su nombre, contraseña ni rol.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
