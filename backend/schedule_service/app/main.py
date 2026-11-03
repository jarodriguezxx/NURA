from fastapi import FastAPI
from fastapi import Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db

from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError

from app.schemas.disponibilidad import DisponibilidadCreate

app = FastAPI(
    title="NURA - Servicio de Agenda",
    description="Microservicio para gestionar la disponibilidad y las citas",
    version="1.0.0"
)

@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "schedule_service"
    }

@app.get("/health/db")
async def health_database(
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(text("SELECT 1"))

    return {
        "status": "ok",
        "database": "schedule_db",
        "connection": result.scalar_one()
    }

@app.post("/api/agenda/disponibilidad", status_code=201)
async def crear_disponibilidad(
    datos: DisponibilidadCreate,
    db: AsyncSession = Depends(get_db)
):
    consulta = text("""
        INSERT INTO public.disponibilidad (
            id_especialista,
            fecha_inicio,
            fecha_fin,
            dia_semana,
            hora_inicio,
            hora_fin,
            duracion_minutos
        )
        VALUES (
            :id_especialista,
            :fecha_inicio,
            :fecha_fin,
            :dia_semana,
            :hora_inicio,
            :hora_fin,
            :duracion_minutos
        )
        RETURNING id_disponibilidad
    """)

    try:
        resultado = await db.execute(
            consulta,
            datos.model_dump()
        )

        id_generado = resultado.scalar_one()

        await db.commit()

    except SQLAlchemyError:
        await db.rollback()
        raise HTTPException(
            status_code=500,
            detail="No se pudo registrar la disponibilidad"
        )

    return {
        "mensaje": "Disponibilidad registrada correctamente",
        "id_disponibilidad": id_generado
    }

@app.get("/api/agenda/disponibilidad/{id_especialista}")
async def obtener_disponibilidad(
    id_especialista: int,
    db: AsyncSession = Depends(get_db)
):
    consulta = text("""
        SELECT
            id_disponibilidad,
            id_especialista,
            fecha_inicio,
            fecha_fin,
            dia_semana,
            hora_inicio,
            hora_fin,
            duracion_minutos
        FROM public.disponibilidad
        WHERE id_especialista = :id_especialista
        ORDER BY fecha_inicio, dia_semana, hora_inicio
    """)

    resultado = await db.execute(
        consulta,
        {"id_especialista": id_especialista}
    )

    disponibilidades = resultado.mappings().all()

    return [
        dict(disponibilidad)
        for disponibilidad in disponibilidades
    ]