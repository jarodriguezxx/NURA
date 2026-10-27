"""PostgreSQL access for the existing usuario table; no credentials in source."""
import os
from contextlib import contextmanager
import psycopg
from psycopg.rows import dict_row
from fastapi import HTTPException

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
            connect_timeout=5, row_factory=dict_row,
        ) as conn:
            yield conn
    except (psycopg.OperationalError, psycopg.ProgrammingError):
        raise HTTPException(503, "No se pudo consultar la base de usuarios. Revisa PostgreSQL y su configuración.") from None
