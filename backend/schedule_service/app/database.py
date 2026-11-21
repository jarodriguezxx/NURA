import os
import ssl
import certifi
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    async_sessionmaker,
    AsyncSession,
)
from sqlalchemy.engine import URL
from sqlalchemy.pool import NullPool

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

def make_engine(database):
    options = {}
    if os.getenv("DB_SSLMODE") in ("require", "verify-ca", "verify-full"):
        options["connect_args"] = {"ssl": ssl.create_default_context(cafile=certifi.where())}
    if os.getenv("VERCEL"):
        if "-pooler." in os.getenv("DB_HOST", ""):
            raise RuntimeError("Meet requiere la conexion directa de PostgreSQL.")
        options["poolclass"] = NullPool
    return create_async_engine(URL.create(
        "postgresql+asyncpg",
        username=os.getenv("DB_USER", "admin"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "5433")),
        database=database,
    ), **options)


engine = make_engine(os.getenv("SCHEDULE_DB_NAME") or os.getenv("DB_NAME", "schedule_db"))
auth_engine = make_engine(os.getenv("AUTH_DB_NAME", "auth_db"))
patients_engine = make_engine(os.getenv("PATIENTS_DB_NAME", "patients_db"))

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session


AuthSessionLocal = async_sessionmaker(bind=auth_engine, expire_on_commit=False)


async def get_auth_db():
    async with AuthSessionLocal() as session:
        yield session


PatientsSessionLocal = async_sessionmaker(bind=patients_engine, expire_on_commit=False)


async def get_patients_db():
    async with PatientsSessionLocal() as session:
        yield session
