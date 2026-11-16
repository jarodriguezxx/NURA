"""Cambios de franja propios y solicitudes por cita afectada."""
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.franjas import bloquear_agenda
from app.horarios import instante_actual
from app.plazos_citas import puede_solicitar_reagenda
from app.reagendas import NuevaReagenda, crear_reagenda, validar_evento_original
from app.security import AgendaIdentity, Specialist, specialist_identity
from app.zonas import franja_local_a_utc

router = APIRouter(prefix="/api/agenda", tags=["Cambios de franja"])


class CambioFranja(BaseModel):
    model_config = ConfigDict(extra="forbid")
    hora_inicio: time
    hora_fin: time
    duracion_minutos: int = Field(strict=True, gt=0, le=1440)

    @model_validator(mode="after")
    def validar_horas(self):
        if (self.hora_inicio.tzinfo is not None or self.hora_fin.tzinfo is not None
                or self.hora_fin <= self.hora_inicio):
            raise ValueError("Las horas deben ser locales y ordenadas dentro del mismo día.")
        base = date(2000, 1, 1)
        if datetime.combine(base, self.hora_fin) - datetime.combine(base, self.hora_inicio) < timedelta(minutes=self.duracion_minutos):
            raise ValueError("La duración debe caber dentro de la franja.")
        return self


class ReagendaAfectada(NuevaReagenda):
    id_cita: int = Field(strict=True, gt=0, le=2147483647)


def reloj_cambio_franja():
    return instante_actual


def cita_afectada(cita, inicio, fin, duracion):
    paso = timedelta(minutes=duracion)
    return (cita["fecha_inicio"] < inicio or cita["fecha_fin"] > fin
            or cita["fecha_fin"] - cita["fecha_inicio"] != paso
            or (cita["fecha_inicio"] - inicio) % paso != timedelta(0))


@router.post("/franjas/{id_franja}/cambios", status_code=201)
async def iniciar_cambio(
    id_franja: int,
    datos: CambioFranja,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_cambio_franja),
):
    try:
        await bloquear_agenda(db, identity.specialist_id)
        await db.execute(text("SELECT pg_advisory_xact_lock(73643,:id)"), {"id": identity.specialist_id})
        franja = (await db.execute(text("""
            SELECT id_franja,id_especialista,fecha,zona_horaria,hora_inicio,hora_fin,
                   inicio_utc,fin_utc,duracion_minutos
            FROM public.franja_disponibilidad WHERE id_franja=:id FOR UPDATE
        """), {"id": id_franja})).mappings().one_or_none()
        if franja is None:
            raise HTTPException(404, "Franja no encontrada.")
        if franja["id_especialista"] != identity.specialist_id:
            raise HTTPException(403, "No puedes modificar la agenda de otra persona.")
        activa = (await db.execute(text("""
            SELECT EXISTS (SELECT 1 FROM public.cambio_franja WHERE id_franja=:id
                           AND estado IN ('pendiente','revision'))
        """), {"id": id_franja})).scalar_one()
        if activa:
            raise HTTPException(409, "La franja ya tiene un cambio pendiente.")
        if (datos.hora_inicio == franja["hora_inicio"] and datos.hora_fin == franja["hora_fin"]
                and datos.duracion_minutos == franja["duracion_minutos"]):
            raise HTTPException(422, "Indica un cambio en la franja.")
        try:
            nuevo_inicio, nuevo_fin = franja_local_a_utc(
                datetime.combine(franja["fecha"], datos.hora_inicio),
                datetime.combine(franja["fecha"], datos.hora_fin), franja["zona_horaria"])
        except (ValueError, OverflowError):
            raise HTTPException(422, "El horario no es válido o atraviesa un cambio horario.") from None
        conflicto = (await db.execute(text("""
            SELECT EXISTS (SELECT 1 FROM public.franja_disponibilidad f
                WHERE f.id_especialista=:especialista AND f.id_franja<>:franja
                  AND f.inicio_utc < :fin AND f.fin_utc > :inicio)
              OR EXISTS (SELECT 1 FROM public.cambio_franja cf
                WHERE cf.id_especialista=:especialista AND cf.id_franja<>:franja
                  AND cf.estado IN ('pendiente','revision') AND cf.inicio_utc < :fin AND cf.fin_utc > :inicio)
              OR EXISTS (SELECT 1 FROM public.contrapropuesta_cita p
                JOIN public.cita c ON c.id_cita=p.id_cita_propuesta
                WHERE p.tipo='manual' AND c.id_especialista=:especialista AND c.estado<>'cancelada'
                  AND c.fecha_inicio < :fin AND c.fecha_fin > :inicio)
              OR EXISTS (SELECT 1 FROM public.disponibilidad d
                WHERE d.id_especialista=:especialista AND :fecha BETWEEN d.fecha_inicio AND d.fecha_fin
                  AND d.dia_semana=EXTRACT(ISODOW FROM CAST(:fecha AS date)))
              OR EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
                WHERE e.id_especialista=:especialista AND e.fecha=:fecha)
        """), {"especialista": identity.specialist_id, "franja": id_franja,
                "inicio": nuevo_inicio, "fin": nuevo_fin, "fecha": franja["fecha"]})).scalar_one()
        if conflicto:
            raise HTTPException(409, "La nueva franja se cruza con disponibilidad existente o pendiente.")
        citas = (await db.execute(text("""
            SELECT c.id_cita,c.estado,c.modalidad,c.fecha_inicio,c.fecha_fin,
                   c.operacion_meet,c.evento_meet,c.enlace_virtual
            FROM public.cita c WHERE c.id_especialista=:especialista AND c.estado<>'cancelada'
              AND (c.id_franja=:franja OR (c.fecha_inicio < :fin AND c.fecha_fin > :inicio))
            ORDER BY c.id_cita FOR UPDATE
        """), {"especialista": identity.specialist_id, "franja": id_franja,
                "inicio": franja["inicio_utc"], "fin": franja["fin_utc"]})).mappings().all()
        afectadas = [c for c in citas if cita_afectada(c, nuevo_inicio, nuevo_fin, datos.duracion_minutos)]
        ahora = reloj()
        for cita in afectadas:
            if cita["estado"] != "confirmada":
                raise HTTPException(409, "Una cita afectada no está confirmada y requiere revisión.")
            if not puede_solicitar_reagenda(cita["fecha_inicio"], ahora, "especialista"):
                raise HTTPException(409, "Una cita afectada está fuera del plazo de tres horas.")
            if cita["modalidad"] == "virtual":
                validar_evento_original(cita)
            elif cita["modalidad"] != "presencial":
                raise HTTPException(409, "Una cita afectada tiene modalidad no reconocida.")
        if afectadas:
            existentes = (await db.execute(text("""
                SELECT EXISTS (SELECT 1 FROM public.reagenda_cita
                    WHERE id_cita_original=ANY(CAST(:ids AS integer[])) AND estado IN ('pendiente','preparando'))
            """), {"ids": [c["id_cita"] for c in afectadas]})).scalar_one()
            if existentes:
                raise HTTPException(409, "Una cita afectada ya tiene una reagenda activa.")
        estado = "pendiente" if afectadas else "aplicado"
        cambio = (await db.execute(text("""
            INSERT INTO public.cambio_franja
                (id_franja,id_especialista,estado,fecha,zona_horaria,anterior_inicio,anterior_fin,
                 anterior_hora_inicio,anterior_hora_fin,
                 anterior_duracion,hora_inicio,hora_fin,inicio_utc,fin_utc,duracion_minutos,creada_en)
            VALUES (:franja,:especialista,:estado,:fecha,:zona,:anterior_inicio,:anterior_fin,
                    :anterior_hora_inicio,:anterior_hora_fin,
                    :anterior_duracion,:hora_inicio,:hora_fin,:inicio,:fin,:duracion,:ahora)
            RETURNING id_cambio
        """), {"franja": id_franja, "especialista": identity.specialist_id, "estado": estado,
                "fecha": franja["fecha"], "zona": franja["zona_horaria"],
                "anterior_inicio": franja["inicio_utc"], "anterior_fin": franja["fin_utc"],
                "anterior_hora_inicio": franja["hora_inicio"], "anterior_hora_fin": franja["hora_fin"],
                "anterior_duracion": franja["duracion_minutos"], "hora_inicio": datos.hora_inicio,
                "hora_fin": datos.hora_fin, "inicio": nuevo_inicio, "fin": nuevo_fin,
                "duracion": datos.duracion_minutos, "ahora": ahora})).scalar_one()
        if afectadas:
            await db.execute(text("""
                INSERT INTO public.cambio_franja_cita (id_cambio,id_cita) VALUES (:cambio,:cita)
            """), [{"cambio": cambio, "cita": cita["id_cita"]} for cita in afectadas])
        else:
            await db.execute(text("""
                UPDATE public.franja_disponibilidad SET hora_inicio=:hora_inicio,hora_fin=:hora_fin,
                    inicio_utc=:inicio,fin_utc=:fin,duracion_minutos=:duracion WHERE id_franja=:id
            """), {"hora_inicio": datos.hora_inicio, "hora_fin": datos.hora_fin,
                    "inicio": nuevo_inicio, "fin": nuevo_fin, "duracion": datos.duracion_minutos,
                    "id": id_franja})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError as error:
        await db.rollback()
        if getattr(error.orig, "sqlstate", None) in ("23P01", "23505"):
            raise HTTPException(409, "La franja o su cambio entraron en conflicto.") from None
        raise HTTPException(503, "No se pudo registrar el cambio de franja.") from None
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo registrar el cambio de franja.") from None
    return {"id_cambio": cambio, "id_franja": id_franja, "estado": estado,
            "citas_afectadas": [c["id_cita"] for c in afectadas]}


@router.get("/cambios-franja/{id_cambio}")
async def consultar_cambio(id_cambio: int, identity: Specialist = Depends(specialist_identity),
                           db: AsyncSession = Depends(get_db)):
    try:
        cambio = (await db.execute(text("""
            SELECT id_cambio,id_franja,estado,fecha,zona_horaria,hora_inicio,hora_fin,
                   inicio_utc,fin_utc,duracion_minutos,motivo_revision,limpieza_pendiente
            FROM public.cambio_franja WHERE id_cambio=:id AND id_especialista=:especialista
        """), {"id": id_cambio, "especialista": identity.specialist_id})).mappings().one_or_none()
        if cambio is None:
            raise HTTPException(404, "Cambio de franja no encontrado.")
        afectadas = (await db.execute(text("""
            SELECT a.id_cita,a.id_reagenda,r.estado AS estado_reagenda
            FROM public.cambio_franja_cita a LEFT JOIN public.reagenda_cita r ON r.id_reagenda=a.id_reagenda
            WHERE a.id_cambio=:id ORDER BY a.id_cita
        """), {"id": id_cambio})).mappings().all()
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el cambio de franja.") from None
    return {**dict(cambio), "citas_afectadas": [dict(row) for row in afectadas]}


@router.get("/franjas/{id_franja}/cambios")
async def listar_cambios(id_franja: int, identity: Specialist = Depends(specialist_identity),
                         db: AsyncSession = Depends(get_db)):
    try:
        franja = (await db.execute(text("""
            SELECT id_especialista FROM public.franja_disponibilidad WHERE id_franja=:id
        """), {"id": id_franja})).mappings().one_or_none()
        if franja is None:
            raise HTTPException(404, "Franja no encontrada.")
        if franja["id_especialista"] != identity.specialist_id:
            raise HTTPException(403, "No puedes consultar la agenda de otra persona.")
        cambios = (await db.execute(text("""
            SELECT id_cambio,id_franja,estado,creada_en,motivo_revision,limpieza_pendiente
            FROM public.cambio_franja WHERE id_franja=:id AND id_especialista=:especialista
            ORDER BY id_cambio DESC LIMIT 100
        """), {"id": id_franja, "especialista": identity.specialist_id})).mappings().all()
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar los cambios de franja.") from None
    return {"cambios": [dict(row) for row in cambios]}


@router.post("/cambios-franja/{id_cambio}/reagendas", status_code=201)
async def reagendar_afectada(id_cambio: int, datos: ReagendaAfectada,
                             identity: Specialist = Depends(specialist_identity),
                             db: AsyncSession = Depends(get_db), reloj=Depends(reloj_cambio_franja)):
    try:
        await db.execute(text("SELECT pg_advisory_xact_lock(73643,:id)"), {"id": identity.specialist_id})
        cambio = (await db.execute(text("""
            SELECT estado FROM public.cambio_franja WHERE id_cambio=:id AND id_especialista=:especialista FOR UPDATE
        """), {"id": id_cambio, "especialista": identity.specialist_id})).mappings().one_or_none()
        if cambio is None:
            raise HTTPException(404, "Cambio de franja no encontrado.")
        if cambio["estado"] != "pendiente":
            raise HTTPException(409, "El cambio ya no está pendiente.")
        afectada = (await db.execute(text("""
            SELECT id_reagenda FROM public.cambio_franja_cita WHERE id_cambio=:cambio AND id_cita=:cita FOR UPDATE
        """), {"cambio": id_cambio, "cita": datos.id_cita})).mappings().one_or_none()
        if afectada is None:
            raise HTTPException(404, "Cita afectada no encontrada.")
        if afectada["id_reagenda"] is not None:
            raise HTTPException(409, "La cita ya tiene una solicitud para este cambio.")
        profesional = AgendaIdentity(role="especialista", user_id=identity.user_id,
                                     specialist_id=identity.specialist_id)
        resultado = await crear_reagenda(datos.id_cita, NuevaReagenda(inicio_utc=datos.inicio_utc),
                                         profesional, db, reloj, confirmar=False)
        await db.execute(text("""
            UPDATE public.cambio_franja_cita SET id_reagenda=:reagenda
            WHERE id_cambio=:cambio AND id_cita=:cita
        """), {"reagenda": resultado["id_reagenda"], "cambio": id_cambio, "cita": datos.id_cita})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo enviar la solicitud de reagenda.") from None
    return {"id_cambio": id_cambio, **resultado}


@router.post("/cambios-franja/{id_cambio}/descartar")
async def descartar_cambio(id_cambio: int, identity: Specialist = Depends(specialist_identity),
                           db: AsyncSession = Depends(get_db)):
    try:
        await db.execute(text("SELECT pg_advisory_xact_lock(73643,:id)"), {"id": identity.specialist_id})
        fila = (await db.execute(text("""
            SELECT estado FROM public.cambio_franja WHERE id_cambio=:id AND id_especialista=:especialista FOR UPDATE
        """), {"id": id_cambio, "especialista": identity.specialist_id})).mappings().one_or_none()
        if fila is None:
            raise HTTPException(404, "Cambio de franja no encontrado.")
        if fila["estado"] not in ("pendiente", "revision"):
            raise HTTPException(409, "El cambio ya está resuelto.")
        await db.execute(text("""
            UPDATE public.cambio_franja SET estado='descartado',limpieza_pendiente=true WHERE id_cambio=:id
        """), {"id": id_cambio})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo descartar el cambio de franja.") from None
    return {"id_cambio": id_cambio, "estado": "descartado"}
