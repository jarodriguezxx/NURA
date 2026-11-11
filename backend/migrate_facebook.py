"""Migración aditiva explícita de Comunidad; no borra ni rellena datos."""
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

from app.modules.autenticacion.database import connection


def run():
    migration = Path(__file__).parent / "migrations/008_comunidad_facebook.sql"
    with connection() as conn:
        conn.execute(migration.read_text(encoding="utf-8"))
    print("OK: tablas de fijadas y auditoría listas; no se modificaron publicaciones ni cuentas.")


if __name__ == "__main__":
    run()
