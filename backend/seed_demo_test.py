"""Real PostgreSQL checks; requires an isolated DB_NAME=nura_auth_test_* database."""
import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

import psycopg
from argon2 import PasswordHasher
from fastapi.security import HTTPAuthorizationCredentials
from seed_demo import DEMO_EMAIL, DEMO_PASSWORD, DEMO_ROLE, seed_demo_account, settings
from app.modules.autenticacion.service import create_session, authenticated_profile


def run():
    assert os.environ.get("DB_NAME", "").startswith("nura_auth_test_"), "Use a temporary database, never auth_db"
    with psycopg.connect(**settings()) as conn:
        assert seed_demo_account(conn) is True
        conn.commit()
        row = conn.execute("SELECT nombre,correo,contrasena,tipo FROM public.usuario WHERE correo=%s", (DEMO_EMAIL,)).fetchone()
        assert row[3] == DEMO_ROLE and row[2].startswith("$argon2id$")
        assert PasswordHasher().verify(row[2], DEMO_PASSWORD)
        assert seed_demo_account(conn) is False
        assert conn.execute("SELECT nombre,correo,contrasena,tipo FROM public.usuario WHERE correo=%s", (DEMO_EMAIL,)).fetchone() == row
        conn.commit()
    session = create_session(DEMO_EMAIL, DEMO_PASSWORD)
    profile = authenticated_profile(HTTPAuthorizationCredentials(scheme="Bearer", credentials=session["access_token"]))
    assert profile == {"nombre": "Andrea Ruiz", "correo": DEMO_EMAIL, "rol": DEMO_ROLE}
    with psycopg.connect(**settings()) as conn:
        # An existing local account with the same email, even a patient, must remain untouched.
        conn.execute("UPDATE public.usuario SET nombre=%s,correo=%s,contrasena=%s,tipo=%s WHERE correo=%s",
                     ("Cuenta existente", DEMO_EMAIL.upper(), "hash-existente-no-modificar", "Paciente", DEMO_EMAIL))
        before = conn.execute("SELECT * FROM public.usuario WHERE lower(correo)=%s", (DEMO_EMAIL,)).fetchone()
        assert seed_demo_account(conn) is False
        assert conn.execute("SELECT * FROM public.usuario WHERE lower(correo)=%s", (DEMO_EMAIL,)).fetchone() == before
    with patch.dict(os.environ, {"DB_HOST": "database.example.com"}):
        try:
            settings()
        except ValueError:
            pass
        else:
            raise AssertionError("Remote database must be refused")
    result = subprocess.run([sys.executable, str(Path(__file__).with_name("seed_demo.py"))], capture_output=True)
    assert result.returncode == 2, "Explicit --local-demo confirmation is required"
    print("OK: alta local, hash Argon2, login y rol, repetición sin cambios, cuenta existente preservada y rechazo de host remoto")


if __name__ == "__main__":
    run()
