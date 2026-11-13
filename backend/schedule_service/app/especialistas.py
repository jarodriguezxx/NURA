"""Catálogo mínimo de especialistas activos para pacientes vinculados."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_auth_db, get_db
from app.security import Patient, patient_identity

router = APIRouter(prefix="/api/agenda", tags=["Especialistas"])


@router.get("/especialistas")
async def listar_especialistas(
    _identity: Patient = Depends(patient_identity),
    auth_db: AsyncSession = Depends(get_auth_db),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await auth_db.execute(text("""
            SELECT e.id_especialista, u.nombre, u.tipo AS especialidad
            FROM public.especialistas e
            JOIN public.usuario u ON u.id_usuario = e.id_usuario
            WHERE e.estado = true AND lower(trim(u.tipo)) IN ('nutrióloga', 'psicóloga')
            ORDER BY u.nombre, e.id_especialista
        """))
        people = [dict(row) for row in result.mappings().all()]
        tarifas = await db.execute(text("""
            SELECT id_especialista, precio_centavos FROM public.tarifa_especialista
            WHERE id_especialista = ANY(CAST(:ids AS integer[]))
        """), {"ids": [person["id_especialista"] for person in people]})
        by_id = {row["id_especialista"]: row["precio_centavos"] for row in tarifas.mappings().all()}
        for person in people:
            person["precio_centavos"] = by_id.get(person["id_especialista"])
        return {"especialistas": people}
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las especialistas.") from None
