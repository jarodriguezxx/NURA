"""Configuración del consultorio propio, sin alterar citas ya registradas."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.security import Specialist, specialist_identity

router = APIRouter(prefix="/api/agenda/consultorio", tags=["Consultorio"])


class Consultorio(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    ubicacion: str = Field(min_length=1, max_length=255)
    direccion: str = Field(min_length=1, max_length=500)


@router.get("")
async def consultar_consultorio(
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    try:
        fila = (await db.execute(text("""
            SELECT ubicacion, direccion FROM public.consultorio_especialista
            WHERE id_especialista = :id
        """), {"id": identity.specialist_id})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el consultorio.") from None
    return {"consultorio": dict(fila) if fila is not None else None}


@router.put("")
async def configurar_consultorio(
    datos: Consultorio,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    try:
        await db.execute(text("""
            INSERT INTO public.consultorio_especialista (id_especialista, ubicacion, direccion)
            VALUES (:id, :ubicacion, :direccion)
            ON CONFLICT (id_especialista) DO UPDATE
            SET ubicacion = EXCLUDED.ubicacion, direccion = EXCLUDED.direccion
        """), {"id": identity.specialist_id, **datos.model_dump()})
        await db.commit()
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo guardar el consultorio.") from None
    return {"consultorio": datos.model_dump()}
