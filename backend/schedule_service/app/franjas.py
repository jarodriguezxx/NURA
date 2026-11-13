"""Persistencia de franjas concretas, separada de la disponibilidad anterior."""
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from datetime import date
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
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
    manuales = await db.execute(text("""
        SELECT EXISTS (
            SELECT 1 FROM public.contrapropuesta_cita p
            JOIN public.cita c ON c.id_cita = p.id_cita_propuesta
            JOIN public.cita original ON original.id_cita = p.id_cita_original
            JOIN public.franja_disponibilidad f ON f.id_franja = original.id_franja
            WHERE p.tipo = 'manual' AND c.id_especialista = :id AND c.estado <> 'cancelada'
              AND (c.fecha_inicio AT TIME ZONE f.zona_horaria)::date <= :fin
              AND ((c.fecha_fin - interval '1 microsecond') AT TIME ZONE f.zona_horaria)::date >= :inicio
        )
    """), parametros)
    if manuales.scalar_one():
        raise HTTPException(409, "Hay una contrapropuesta manual vigente en ese período.")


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
                    cambio = await db.execute(text("""
                        SELECT EXISTS (SELECT 1 FROM public.cambio_franja cf
                            WHERE cf.id_especialista=:id AND cf.estado IN ('pendiente','revision')
                              AND cf.inicio_utc < :fin AND cf.fin_utc > :inicio)
                    """), {"id": identity.specialist_id,
                            "inicio": candidato.inicio_utc, "fin": candidato.fin_utc})
                    if cambio.scalar_one():
                        resultado["error"] = "cambio_franja_pendiente"
                        resultados.append(resultado)
                        continue
                    manual = await db.execute(text("""
                        SELECT EXISTS (
                            SELECT 1 FROM public.contrapropuesta_cita p
                            JOIN public.cita c ON c.id_cita = p.id_cita_propuesta
                            WHERE p.tipo = 'manual' AND c.id_especialista = :id
                              AND c.estado <> 'cancelada'
                              AND c.fecha_inicio < :fin AND c.fecha_fin > :inicio
                        )
                    """), {"id": identity.specialist_id,
                            "inicio": candidato.inicio_utc, "fin": candidato.fin_utc})
                    if manual.scalar_one():
                        resultado["error"] = "contrapropuesta_manual_ocupada"
                        resultados.append(resultado)
                        continue
                    inserted = await db.execute(text("""
                        INSERT INTO public.franja_disponibilidad
                        (id_especialista, fecha, hora_inicio, hora_fin, zona_horaria,
                         inicio_utc, fin_utc, duracion_minutos, grupo_id,
                         modalidades, ubicacion, direccion, reservable)
                        VALUES (:id, :fecha, :hora_inicio, :hora_fin, :zona,
                                :inicio, :fin, :duracion, :grupo,
                                 :modalidades, :ubicacion, :direccion, true)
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
            SELECT f.id_franja, f.fecha, f.hora_inicio, f.hora_fin, f.zona_horaria,
                   f.inicio_utc, f.fin_utc, f.duracion_minutos, f.grupo_id,
                   f.modalidades, f.ubicacion, f.direccion, f.reservable,
                   EXISTS (SELECT 1 FROM public.cambio_franja cf
                       WHERE cf.id_franja=f.id_franja AND cf.estado IN ('pendiente','revision')) AS cambio_pendiente
            FROM public.franja_disponibilidad f
            WHERE f.id_especialista = :id AND f.fecha BETWEEN :inicio AND :fin
            ORDER BY f.fecha, f.inicio_utc, f.id_franja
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
        cambio = await db.execute(text("""
            SELECT EXISTS (SELECT 1 FROM public.cambio_franja
                           WHERE id_franja=:id AND estado IN ('pendiente','revision'))
        """), {"id": id_franja})
        if cambio.scalar_one():
            raise HTTPException(409, "La franja tiene un cambio pendiente de resolución.")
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
            SET modalidades = :modalidades, ubicacion = :ubicacion, direccion = :direccion, reservable = true
            WHERE id_franja = :id
        """), {**datos.model_dump(), "id": id_franja})
        await db.commit()
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudieron configurar las modalidades de la franja.") from None
    return {"id_franja": id_franja, **datos.model_dump()}


@router.delete("/{id_franja}")
async def eliminar_franja(
    id_franja: int,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
):
    """Retira una franja libre sin afectar citas ni historial asociado."""
    try:
        # Usa el mismo lock de especialista que las reservas y cambios multi-cita.
        await db.execute(text("SELECT pg_advisory_xact_lock(73643, :id)"),
                         {"id": identity.specialist_id})
        row = await db.execute(text("""
            SELECT id_especialista, inicio_utc, fin_utc
            FROM public.franja_disponibilidad WHERE id_franja=:id FOR UPDATE
        """), {"id": id_franja})
        franja = row.mappings().one_or_none()
        if franja is None:
            raise HTTPException(404, "Franja no encontrada.")
        if franja["id_especialista"] != identity.specialist_id:
            raise HTTPException(403, "No puedes eliminar la disponibilidad de otra persona.")

        cita = await db.execute(text("""
            SELECT EXISTS (
                SELECT 1 FROM public.cita
                WHERE id_especialista=:especialista
                  AND estado IN ('pendiente','pendiente_pago','confirmada','preparando')
                  AND (id_franja=:franja OR (fecha_inicio < :fin AND fecha_fin > :inicio))
            )
        """), {"especialista": identity.specialist_id, "franja": id_franja,
                "inicio": franja["inicio_utc"], "fin": franja["fin_utc"]})
        if cita.scalar_one():
            raise HTTPException(409, "No puedes eliminar esta franja porque tiene citas agendadas.")

        cambios = await db.execute(text("""
            SELECT EXISTS (SELECT 1 FROM public.cambio_franja
                           WHERE id_franja=:id AND estado IN ('pendiente','revision'))
        """), {"id": id_franja})
        if cambios.scalar_one():
            raise HTTPException(409, "No puedes eliminar la franja mientras tenga un cambio en curso.")

        historial = await db.execute(text("""
            SELECT EXISTS (SELECT 1 FROM public.cambio_franja WHERE id_franja=:id)
        """), {"id": id_franja})
        if historial.scalar_one():
            raise HTTPException(409, "Esta franja conserva un historial de cambios y no se puede eliminar.")

        await db.execute(text("DELETE FROM public.franja_disponibilidad WHERE id_franja=:id"),
                         {"id": id_franja})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "La franja tiene información vinculada y debe conservarse.") from None
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo eliminar la franja.") from None
    return {"id_franja": id_franja, "eliminada": True}
