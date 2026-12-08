"""Catálogo mínimo de especialistas activos para pacientes vinculados."""
import os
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
        query = """
            SELECT e.id_especialista, u.nombre, u.tipo AS especialidad
            FROM public.especialistas e
            JOIN public.usuario u ON u.id_usuario = e.id_usuario
            WHERE e.estado = true AND lower(trim(u.tipo)) IN ('nutrióloga', 'psicóloga')
              AND (:scoped=false OR EXISTS (SELECT 1 FROM public.paciente_nutriologa a WHERE a.id_nutriologa_usuario=e.id_usuario AND a.id_paciente_usuario=:patient))
            ORDER BY u.nombre, e.id_especialista
        """
        scoped = os.getenv('PACIENTES_POR_NUTRIOLOGA', '0') == '1'
        if not scoped:
            query = query[:query.index('              AND (:scoped')] + ' ORDER BY u.nombre,e.id_especialista'
        result = await auth_db.execute(text(query), {'scoped': scoped, 'patient': _identity.user_id})
        people = [dict(row) for row in result.mappings().all()]
        tarifas = await db.execute(text("""
            SELECT id_especialista, precio_centavos FROM public.tarifa_especialista
            WHERE id_especialista = ANY(CAST(:ids AS integer[]))
        """), {"ids": [person["id_especialista"] for person in people]})
        by_id = {row["id_especialista"]: row["precio_centavos"] for row in tarifas.mappings().all()}
        for person in people:
            person["precio_centavos"] = by_id.get(person["id_especialista"])
        return {"especialistas": people, "asignacion_requerida": scoped and not people}
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las especialistas.") from None
