"""Persistencia de franjas concretas, separada de la disponibilidad anterior."""
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from datetime import date
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.repeticiones import generar_candidatos
from app.schemas.franja import MAX_DIAS, ConfigurarFranja, RegistroFranjas
from app.security import Specialist, specialist_identity

router = APIRouter(prefix="/api/agenda/franjas", tags=["Franjas por fecha"])


async def bloquear_agenda(db, specialist_id):
    # Todos los escritores de disponibilidad de esta API comparten el mismo bloqueo.
    await db.execute(text("SELECT pg_advisory_xact_lock(73641, :id)"), {"id": specialist_id})


async def verificar_escritura_anterior(db, specialist_id, inicio, fin, dia_semana=None):
    """Evita mezclar modelos en una fecha; admite instalaciones aún sin migrar."""
    await bloquear_agenda(db, specialist_id)
    tabla = await db.execute(text("SELECT to_regclass('public.franja_disponibilidad')"))
    if tabla.scalar_one_or_none() is None:
        return
    parametros = {"id": specialist_id, "inicio": inicio, "fin": fin, "dia": dia_semana}
    result = await db.execute(text("""
        SELECT EXISTS (
            SELECT 1 FROM public.franja_disponibilidad
            WHERE id_especialista = :id AND fecha BETWEEN :inicio AND :fin
              AND (CAST(:dia AS integer) IS NULL OR EXTRACT(ISODOW FROM fecha) = :dia)
        )
    """), parametros)
    if result.scalar_one():
        raise HTTPException(409, "Ya existen franjas por fecha; no se pueden mezclar ambos modelos ese día.")


@router.post("")
async def registrar_franjas(
    datos: RegistroFranjas,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    grupo = uuid4() if datos.tipo == "repeticion" else None
    inicio = datos.fecha if datos.tipo == "fecha" else datos.fecha_inicio
    fin = datos.fecha if datos.tipo == "fecha" else datos.fecha_fin
    dias = [inicio.isoweekday()] if datos.tipo == "fecha" else datos.dias_semana
    resultados = []
    try:
        await bloquear_agenda(db, identity.specialist_id)
        # Orden común para respuestas reproducibles y protección de la transacción.
        candidatos = []
        for franja in datos.franjas:
            for candidato in generar_candidatos(inicio, fin, dias, franja.hora_inicio,
                                                franja.hora_fin, datos.zona_horaria):
                candidatos.append((candidato, franja))
        candidatos.sort(key=lambda entry: (entry[0].fecha, entry[1].hora_inicio, entry[1].hora_fin))
        for candidato, franja in candidatos:
            resultado = {"fecha": candidato.fecha, "hora_inicio": franja.hora_inicio,
                         "hora_fin": franja.hora_fin, "id_franja": None, "error": candidato.error}
            if candidato.error is None:
                # No adivinar la zona ni la precedencia de los registros anteriores.
                legacy = await db.execute(text("""
                    SELECT EXISTS (
                        SELECT 1 FROM public.disponibilidad
                        WHERE id_especialista = :id AND :fecha BETWEEN fecha_inicio AND fecha_fin
                          AND dia_semana = EXTRACT(ISODOW FROM CAST(:fecha AS date))
                    ) OR EXISTS (
                        SELECT 1 FROM public.excepcion_disponibilidad
                        WHERE id_especialista = :id AND fecha = :fecha
                    )
                """), {"id": identity.specialist_id, "fecha": candidato.fecha})
                if legacy.scalar_one():
                    resultado["error"] = "modelo_anterior_requiere_revision"
                else:
                    inserted = await db.execute(text("""
                        INSERT INTO public.franja_disponibilidad
                        (id_especialista, fecha, hora_inicio, hora_fin, zona_horaria,
                         inicio_utc, fin_utc, duracion_minutos, grupo_id,
                         modalidades, ubicacion, direccion)
                        VALUES (:id, :fecha, :hora_inicio, :hora_fin, :zona,
                                :inicio, :fin, :duracion, :grupo,
                                :modalidades, :ubicacion, :direccion)
                        ON CONFLICT DO NOTHING RETURNING id_franja
                    """), {"id": identity.specialist_id, "fecha": candidato.fecha,
                            "hora_inicio": franja.hora_inicio, "hora_fin": franja.hora_fin,
                            "zona": datos.zona_horaria, "inicio": candidato.inicio_utc,
                            "fin": candidato.fin_utc, "duracion": franja.duracion_minutos, "grupo": grupo,
                            "modalidades": franja.modalidades, "ubicacion": franja.ubicacion,
                            "direccion": franja.direccion})
                    resultado["id_franja"] = inserted.scalar_one_or_none()
                    if resultado["id_franja"] is None:
                        resultado["error"] = "franja_solapada"
            resultados.append(resultado)
        await db.commit()
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudieron registrar las franjas. Verifica la conexión y la migración 005.") from None
    guardadas = sum(r["id_franja"] is not None for r in resultados)
    return {"grupo_id": grupo, "guardadas": guardadas, "rechazadas": len(resultados) - guardadas,
            "resultados": resultados}


@router.get("")
async def consultar_franjas(
    fecha_inicio: date = Query(),
    fecha_fin: date = Query(),
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    if not 1 <= (fecha_fin - fecha_inicio).days + 1 <= MAX_DIAS:
        raise HTTPException(422, f"El período debe contener entre 1 y {MAX_DIAS} días.")
    try:
        result = await db.execute(text("""
            SELECT id_franja, fecha, hora_inicio, hora_fin, zona_horaria,
                   inicio_utc, fin_utc, duracion_minutos, grupo_id,
                   modalidades, ubicacion, direccion
            FROM public.franja_disponibilidad
            WHERE id_especialista = :id AND fecha BETWEEN :inicio AND :fin
            ORDER BY fecha, inicio_utc, id_franja
        """), {"id": identity.specialist_id, "inicio": fecha_inicio, "fin": fecha_fin})
        return [dict(row) for row in result.mappings().all()]
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las franjas.") from None


@router.put("/{id_franja}")
async def configurar_franja(
    id_franja: int,
    datos: ConfigurarFranja,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    """Fija modalidades una sola vez o las corrige si aún no hay citas vigentes."""
    try:
        await bloquear_agenda(db, identity.specialist_id)
        row = await db.execute(text("""
            SELECT id_especialista, inicio_utc, fin_utc
            FROM public.franja_disponibilidad
            WHERE id_franja = :id
            FOR UPDATE
        """), {"id": id_franja})
        franja = row.mappings().one_or_none()
        if franja is None:
            await db.rollback()
            raise HTTPException(404, "Franja no encontrada.")
        if franja["id_especialista"] != identity.specialist_id:
            await db.rollback()
            raise HTTPException(403, "No puedes modificar la agenda de otra persona.")
        # Antes de la etapa 2 no se altera nada que afecte citas vigentes.
        citas = await db.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM public.cita
                WHERE id_especialista = :id AND estado <> 'cancelada'
                  AND fecha_inicio < :fin AND fecha_fin > :inicio
            )
        """), {"id": identity.specialist_id, "inicio": franja["inicio_utc"], "fin": franja["fin_utc"]})
        if citas.scalar_one():
            await db.rollback()
            raise HTTPException(
                409, "La franja tiene citas vigentes; modificar la disponibilidad que las afecta queda para la etapa 2.")
        await db.execute(text("""
            UPDATE public.franja_disponibilidad
            SET modalidades = :modalidades, ubicacion = :ubicacion, direccion = :direccion
            WHERE id_franja = :id
        """), {**datos.model_dump(), "id": id_franja})
        await db.commit()
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudieron configurar las modalidades de la franja.") from None
    return {"id_franja": id_franja, **datos.model_dump()}
