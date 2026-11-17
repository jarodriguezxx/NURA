"""Aplicar explícitamente después de respaldar la base local elegida."""
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

from app.modules.autenticacion.database import connection


def run():
    with connection() as conn:
        for name in ("008_comunidad_facebook.sql", "016_comunidad_foro.sql", "017_foro_moderacion.sql"):
            conn.execute((Path(__file__).parent / "migrations" / name).read_text(encoding="utf-8"))
    print("OK: Foro, moderación y auditoría listos; se conservaron publicaciones y fijadas existentes.")


if __name__ == "__main__":
    run()
