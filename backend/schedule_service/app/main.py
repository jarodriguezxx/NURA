import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.cloud_jobs import router as cloud_jobs_router
from app.avisos import router as avisos_router
from app.database import get_db

from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError

from app.schemas.disponibilidad import DisponibilidadCreate
from app.schemas.excepcion import ExcepcionCreate
from app.security import Specialist, specialist_identity
from app.citas import router as citas_router
from app.consultorio import router as consultorio_router
from app.contrapropuestas import router as contrapropuestas_router
from app.reagendas import router as reagendas_router
from app.cambios_franja import router as cambios_franja_router
from app.franjas import router as franjas_router, verificar_escritura_anterior
from app.horarios import router as horarios_router
from app.especialistas import router as especialistas_router
from app.pagos import router as pagos_router

app = FastAPI(
    title="NURA - Servicio de Agenda",
    description="Microservicio para gestionar la disponibilidad y las citas",
    version="1.0.0"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
                       origin.strip().rstrip("/")
                       for origin in os.getenv("FRONTEND_ORIGINS", os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")).split(",")
                       if origin.strip()
                   ],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(cloud_jobs_router)
app.include_router(avisos_router)
app.include_router(franjas_router)
app.include_router(horarios_router)
app.include_router(especialistas_router)
app.include_router(pagos_router)
app.include_router(citas_router)
app.include_router(consultorio_router)
app.include_router(contrapropuestas_router)
app.include_router(reagendas_router)
app.include_router(cambios_franja_router)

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
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db)
):
    if datos.id_especialista != identity.specialist_id:
        raise HTTPException(status_code=403, detail="No puedes modificar otra agenda.")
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
        await verificar_escritura_anterior(db, identity.specialist_id, datos.fecha_inicio,
                                           datos.fecha_fin, datos.dia_semana)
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
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db)
):
    if id_especialista != identity.specialist_id:
        raise HTTPException(status_code=403, detail="No puedes consultar otra agenda.")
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


@app.post("/api/agenda/excepciones", status_code=201)
async def crear_excepcion(
    datos: ExcepcionCreate,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    consulta = text("""
        INSERT INTO public.excepcion_disponibilidad
            (id_especialista, fecha, disponible, hora_inicio, hora_fin, motivo)
        VALUES (:id_especialista, :fecha, :disponible, :hora_inicio, :hora_fin, :motivo)
        ON CONFLICT ON CONSTRAINT uq_excepcion_especialista_fecha DO NOTHING
        RETURNING id_excepcion
    """)
    try:
        await verificar_escritura_anterior(db, identity.specialist_id, datos.fecha, datos.fecha)
        resultado = await db.execute(consulta, {**datos.model_dump(), "id_especialista": identity.specialist_id})
        id_generado = resultado.scalar_one_or_none()
        if id_generado is None:
            await db.rollback()
            raise HTTPException(status_code=409, detail="Ya existe una excepción para esa fecha.")
        await db.commit()
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(status_code=503, detail="No se pudo registrar la excepción.") from None
    return {"id_excepcion": id_generado}


@app.get("/api/agenda/excepciones")
async def obtener_excepciones(
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    try:
        resultado = await db.execute(text("""
            SELECT id_excepcion, fecha, disponible, hora_inicio, hora_fin, motivo
            FROM public.excepcion_disponibilidad
            WHERE id_especialista = :id_especialista
            ORDER BY fecha, id_excepcion
        """), {"id_especialista": identity.specialist_id})
        return [dict(row) for row in resultado.mappings().all()]
    except (SQLAlchemyError, OSError):
        raise HTTPException(status_code=503, detail="No se pudieron consultar las excepciones.") from None
