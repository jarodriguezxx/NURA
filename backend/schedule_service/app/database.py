import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    async_sessionmaker,
    AsyncSession,
)
from sqlalchemy.engine import URL

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

def make_engine(database):
    return create_async_engine(URL.create(
        "postgresql+asyncpg",
        username=os.getenv("DB_USER", "admin"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "5433")),
        database=database,
    ))


engine = make_engine(os.getenv("DB_NAME", "schedule_db"))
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
