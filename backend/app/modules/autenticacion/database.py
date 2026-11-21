"""PostgreSQL access for the existing usuario table; no credentials in source."""
import logging
import os
from contextlib import contextmanager
import certifi
import psycopg
from psycopg.rows import dict_row
from fastapi import HTTPException

logger = logging.getLogger("nura.database")

@contextmanager
def connection():
    if not os.getenv("DB_PASSWORD"):
        raise HTTPException(503, "Falta configurar la conexión con PostgreSQL en el backend.")
    try:
        with psycopg.connect(
            host=os.getenv("DB_HOST", "127.0.0.1"),
            port=os.getenv("DB_PORT", "5433"),
            user=os.getenv("DB_USER", "admin"),
            password=os.environ["DB_PASSWORD"],
            dbname=os.getenv("DB_NAME", "auth_db"),
            connect_timeout=10, row_factory=dict_row,
            sslmode=os.getenv("DB_SSLMODE", "prefer"),
            sslrootcert=certifi.where() if os.getenv("DB_SSLMODE") in ("verify-ca", "verify-full") else None,
        ) as conn:
            yield conn
    except (psycopg.OperationalError, psycopg.ProgrammingError):
        # Every module reuses this connection (talleres, comunidad, diario...): log the real
        # cause (connection down, missing migration column...) instead of blaming "usuarios".
        logger.exception("Fallo de PostgreSQL (host=%s port=%s db=%s)",
                         os.getenv("DB_HOST", "127.0.0.1"), os.getenv("DB_PORT", "5433"),
                         os.getenv("DB_NAME", "auth_db"))
        raise HTTPException(503, "No se pudo consultar la base de datos. Revisa PostgreSQL y su configuración.") from None
