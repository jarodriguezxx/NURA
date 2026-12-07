"""Rechazo de solicitudes con contrapropuesta y decisión del paciente."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_auth_db, get_db
from app.franjas import bloquear_agenda
from app.horarios import MAX_HORARIOS, instante_actual, rango_consulta
from app.plazos_citas import VIGENCIA_PAGO, VIGENCIA_SOLICITUD, puede_solicitar_cita, vencimiento_solicitud
from app.security import AgendaIdentity, Patient, Specialist, agenda_identity, patient_identity, specialist_identity
from app.zonas import validar_zona_iana

router = APIRouter(prefix="/api/agenda", tags=["Contrapropuestas"])


class RechazoConPropuesta(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    motivo: str = Field(min_length=1, max_length=500)
    tipo: Literal["bloque", "manual"]
    modalidad: Literal["presencial", "virtual"] | None = None
    inicio_utc: datetime

    @field_validator("inicio_utc")
    @classmethod
    def validar_instante(cls, valor):
        if valor.utcoffset() is None:
            raise ValueError("El inicio debe incluir un desplazamiento horario explícito.")
        return valor.astimezone(timezone.utc)


def reloj_contrapropuestas():
    return instante_actual


@router.get("/citas/{id_cita}/horarios-propuesta")
async def horarios_propuesta(
    id_cita: int,
    fecha_inicio: date = Query(),
    fecha_fin: date = Query(),
    zona_horaria: str = Query(max_length=100),
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_contrapropuestas),
):
    """Bloques para proponer, sin revelar citas del paciente ni de terceros."""
    try:
        inicio, fin = rango_consulta(fecha_inicio, fecha_fin, zona_horaria)
        zona = validar_zona_iana(zona_horaria)
    except (ValueError, OverflowError):
        raise HTTPException(422, "Indica una zona y un período válidos de hasta 31 días.") from None
    ahora = reloj()
    try:
        original = (await db.execute(text("""
            SELECT c.id_paciente,c.estado,c.modalidad,c.fecha_inicio,c.solicitud_vence,
                   EXISTS (SELECT 1 FROM public.contrapropuesta_cita p
                           WHERE p.id_cita_propuesta=c.id_cita) AS es_contrapropuesta,
                   EXISTS (SELECT 1 FROM public.reagenda_cita r
                           WHERE r.id_cita_propuesta=c.id_cita) AS es_reagenda
            FROM public.cita c WHERE c.id_cita=:cita AND c.id_especialista=:id
        """), {"cita": id_cita, "id": identity.specialist_id})).mappings().one_or_none()
        if original is None:
            raise HTTPException(404, "Solicitud no encontrada.")
        if (original["estado"] != "pendiente" or original["solicitud_vence"] is None
                or original["es_contrapropuesta"] or original["es_reagenda"] or ahora >= original["solicitud_vence"]
                or ahora >= original["fecha_inicio"]):
            raise HTTPException(409, "La solicitud no está pendiente o ya venció.")
        if original["modalidad"] == "presencial":
            consultorio = await db.execute(text("""
                SELECT EXISTS (SELECT 1 FROM public.consultorio_especialista WHERE id_especialista=:id)
            """), {"id": identity.specialist_id})
            if not consultorio.scalar_one():
                raise HTTPException(409, "La especialista no tiene un consultorio configurado.")
        rows = (await db.execute(text("""
            WITH bloques AS (
                SELECT f.id_franja, f.duracion_minutos, paso.inicio AS inicio_utc,
                       paso.inicio + f.duracion_minutos * interval '1 minute' AS fin_utc
                FROM public.franja_disponibilidad f
                CROSS JOIN LATERAL generate_series(f.inicio_utc,
                    f.fin_utc - f.duracion_minutos * interval '1 minute',
                    f.duracion_minutos * interval '1 minute') AS paso(inicio)
                WHERE f.id_especialista=:id AND f.reservable = true
                  AND NOT EXISTS (SELECT 1 FROM public.cambio_franja cf
                      WHERE cf.id_franja=f.id_franja AND cf.estado IN ('pendiente','revision'))
                  AND f.inicio_utc < :fin AND f.fin_utc > :inicio
                  AND NOT EXISTS (SELECT 1 FROM public.disponibilidad d
                      WHERE d.id_especialista=f.id_especialista
                        AND f.fecha BETWEEN d.fecha_inicio AND d.fecha_fin
                        AND d.dia_semana=EXTRACT(ISODOW FROM f.fecha))
                  AND NOT EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
                      WHERE e.id_especialista=f.id_especialista AND e.fecha=f.fecha)
            )
            SELECT b.id_franja,b.duracion_minutos,b.inicio_utc,b.fin_utc
            FROM bloques b
            WHERE b.inicio_utc >= :inicio AND b.inicio_utc < :fin
              AND b.inicio_utc >= :limite_inicio
              AND NOT EXISTS (SELECT 1 FROM public.cita c
                  WHERE c.id_cita <> :cita AND (c.id_especialista=:id OR c.id_paciente=:paciente)
                    AND c.estado <> 'cancelada'
                    AND c.fecha_inicio < b.fin_utc AND c.fecha_fin > b.inicio_utc)
            ORDER BY b.inicio_utc,b.id_franja LIMIT :limite
        """), {"id": identity.specialist_id, "cita": id_cita, "paciente": original["id_paciente"],
                "inicio": inicio, "fin": fin, "limite_inicio": ahora + VIGENCIA_SOLICITUD,
                "limite": MAX_HORARIOS + 1})).mappings().all()
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar horarios para proponer.") from None
    if len(rows) > MAX_HORARIOS:
        raise HTTPException(422, "La consulta supera 5.000 horarios. Reduce el período.")
    return {"id_cita": id_cita, "zona_horaria": zona_horaria,
            "horarios": [{**dict(row), "inicio_local": row["inicio_utc"].astimezone(zona),
                           "fin_local": row["fin_utc"].astimezone(zona)} for row in rows]}


@router.post("/citas/{id_cita}/rechazar", status_code=201)
async def rechazar_con_propuesta(
    id_cita: int,
    datos: RechazoConPropuesta,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_contrapropuestas),
):
    """Rechaza la solicitud y retiene la alternativa en una misma transacción."""
    try:
        # Identificar paciente antes de adquirir bloqueos compartidos con reservas.
        previo = (await db.execute(text("""
            SELECT id_paciente FROM public.cita
            WHERE id_cita = :cita AND id_especialista = :especialista
        """), {"cita": id_cita, "especialista": identity.specialist_id})).mappings().one_or_none()
        if previo is None:
            raise HTTPException(404, "Solicitud no encontrada.")
        await bloquear_agenda(db, identity.specialist_id)
        await db.execute(text("SELECT pg_advisory_xact_lock(73643, :id)"), {"id": identity.specialist_id})
        await db.execute(text("SELECT pg_advisory_xact_lock(73644, :id)"), {"id": previo["id_paciente"]})
        original = (await db.execute(text("""
            SELECT c.id_paciente, c.id_especialista, c.modalidad, c.estado, c.precio_centavos,
                   c.fecha_inicio, c.fecha_fin, c.solicitud_vence, f.zona_horaria,
                   c.operacion_meet, c.evento_meet, c.enlace_virtual,
                   EXISTS (SELECT 1 FROM public.contrapropuesta_cita p
                           WHERE p.id_cita_propuesta = c.id_cita) AS es_contrapropuesta,
                   EXISTS (SELECT 1 FROM public.reagenda_cita r
                           WHERE r.id_cita_propuesta = c.id_cita) AS es_reagenda
            FROM public.cita c LEFT JOIN public.franja_disponibilidad f ON f.id_franja = c.id_franja
            WHERE c.id_cita = :cita AND c.id_especialista = :especialista
            FOR UPDATE OF c
        """), {"cita": id_cita, "especialista": identity.specialist_id})).mappings().one_or_none()
        if original is None or original["id_paciente"] != previo["id_paciente"]:
            raise HTTPException(404, "Solicitud no encontrada.")
        ahora = reloj()
        if (original["estado"] != "pendiente" or original["solicitud_vence"] is None
                or original["es_contrapropuesta"] or original["es_reagenda"] or ahora >= original["solicitud_vence"]
                or ahora >= original["fecha_inicio"]):
            raise HTTPException(409, "La solicitud no está pendiente o ya venció.")
        if original["operacion_meet"] or original["evento_meet"] or original["enlace_virtual"]:
            raise HTTPException(409, "La solicitud requiere revisión antes de rechazarla.")
        if not puede_solicitar_cita(datos.inicio_utc, ahora):
            raise HTTPException(409, "La propuesta requiere al menos dos horas de anticipación.")

        if datos.tipo == "bloque":
            franja = (await db.execute(text("""
                SELECT f.id_franja, f.duracion_minutos
                FROM public.franja_disponibilidad f
                WHERE f.id_especialista = :id AND f.reservable = true
                  AND NOT EXISTS (SELECT 1 FROM public.cambio_franja cf
                      WHERE cf.id_franja=f.id_franja AND cf.estado IN ('pendiente','revision'))
                  AND f.inicio_utc <= :inicio
                  AND mod(EXTRACT(EPOCH FROM (:inicio - f.inicio_utc)), f.duracion_minutos * 60) = 0
                  AND :inicio + f.duracion_minutos * interval '1 minute' <= f.fin_utc
                  AND NOT EXISTS (SELECT 1 FROM public.disponibilidad d
                      WHERE d.id_especialista = f.id_especialista
                        AND f.fecha BETWEEN d.fecha_inicio AND d.fecha_fin
                        AND d.dia_semana = EXTRACT(ISODOW FROM f.fecha))
                  AND NOT EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
                      WHERE e.id_especialista = f.id_especialista AND e.fecha = f.fecha)
                ORDER BY f.id_franja LIMIT 1
            """), {"id": identity.specialist_id, "inicio": datos.inicio_utc})).mappings().one_or_none()
            if franja is None:
                raise HTTPException(409, "El horario no corresponde a un bloque disponible.")
            id_franja = franja["id_franja"]
            fin = datos.inicio_utc + timedelta(minutes=int(franja["duracion_minutos"]))
        else:
            if not original["zona_horaria"]:
                raise HTTPException(409, "No hay zona horaria conocida para verificar la propuesta manual.")
            fin = datos.inicio_utc + (original["fecha_fin"] - original["fecha_inicio"])
            zona = validar_zona_iana(original["zona_horaria"])
            fecha_inicio = datos.inicio_utc.astimezone(zona).date()
            fecha_fin = (fin - timedelta(microseconds=1)).astimezone(zona).date()
            conflicto = (await db.execute(text("""
                SELECT EXISTS (SELECT 1 FROM public.franja_disponibilidad f
                    WHERE f.id_especialista = :id AND f.inicio_utc < :fin AND f.fin_utc > :inicio)
                  OR EXISTS (SELECT 1 FROM public.disponibilidad d
                    WHERE d.id_especialista = :id AND d.fecha_inicio <= :fecha_fin
                      AND d.fecha_fin >= :fecha_inicio)
                  OR EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
                    WHERE e.id_especialista = :id AND e.fecha BETWEEN :fecha_inicio AND :fecha_fin)
            """), {"id": identity.specialist_id, "inicio": datos.inicio_utc, "fin": fin,
                    "fecha_inicio": fecha_inicio, "fecha_fin": fecha_fin})).scalar_one()
            if conflicto:
                raise HTTPException(409, "La propuesta manual se cruza con disponibilidad o datos anteriores.")
            id_franja = None

        ubicacion = direccion = None
        modalidad = datos.modalidad or original["modalidad"]
        if modalidad not in ("presencial", "virtual"):
            raise HTTPException(422, "Selecciona la modalidad para la propuesta.")
        original = dict(original, modalidad=modalidad)
        if original["modalidad"] == "presencial":
            consultorio = (await db.execute(text("""
                SELECT ubicacion, direccion FROM public.consultorio_especialista WHERE id_especialista = :id
            """), {"id": identity.specialist_id})).mappings().one_or_none()
            if consultorio is None:
                raise HTTPException(409, "La especialista no tiene un consultorio configurado.")
            ubicacion, direccion = consultorio["ubicacion"], consultorio["direccion"]
        elif original["modalidad"] != "virtual":
            raise HTTPException(409, "La modalidad requiere revisión.")

        # Liberación e inserción son atómicas; un conflicto revierte también el rechazo.
        await db.execute(text("""
            UPDATE public.cita SET estado = 'cancelada', solicitud_vence = NULL WHERE id_cita = :cita
        """), {"cita": id_cita})
        propuesta_id = (await db.execute(text("""
            INSERT INTO public.cita
                (id_paciente,id_especialista,id_franja,fecha_inicio,fecha_fin,
                 modalidad,estado,ubicacion,direccion,precio_centavos,solicitud_vence)
            VALUES (:paciente,:especialista,:franja,:inicio,:fin,
                    :modalidad,'pendiente',:ubicacion,:direccion,:precio,:vence)
            ON CONFLICT DO NOTHING RETURNING id_cita
        """), {"paciente": original["id_paciente"], "especialista": identity.specialist_id,
                "franja": id_franja, "inicio": datos.inicio_utc, "fin": fin,
                "modalidad": original["modalidad"], "ubicacion": ubicacion, "direccion": direccion,
                "precio": original["precio_centavos"], "vence": vencimiento_solicitud(ahora)})).scalar_one_or_none()
        if propuesta_id is None:
            raise HTTPException(409, "El horario propuesto ya no está disponible.")
        await db.execute(text("""
            INSERT INTO public.contrapropuesta_cita (id_cita_original,id_cita_propuesta,motivo,tipo)
            VALUES (:original,:propuesta,:motivo,:tipo)
        """), {"original": id_cita, "propuesta": propuesta_id, "motivo": datos.motivo, "tipo": datos.tipo})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError, ValueError, OverflowError):
        await db.rollback()
        raise HTTPException(503, "No se pudo registrar la contrapropuesta.") from None
    return {"id_cita_original": id_cita, "id_cita_propuesta": propuesta_id,
            "estado": "pendiente", "solicitud_vence": vencimiento_solicitud(ahora)}


@router.get("/contrapropuestas")
async def listar_contrapropuestas(
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
):
    columna = "id_paciente" if identity.role == "paciente" else "id_especialista"
    identificador = identity.patient_id if identity.role == "paciente" else identity.specialist_id
    try:
        filas = (await db.execute(text(f"""
            SELECT p.id_cita_original, p.id_cita_propuesta, p.motivo, p.tipo,
                   c.id_especialista, c.modalidad, c.estado, c.fecha_inicio AS inicio_utc,
                   c.fecha_fin AS fin_utc, c.solicitud_vence, c.ubicacion, c.direccion
            FROM public.contrapropuesta_cita p JOIN public.cita c ON c.id_cita = p.id_cita_propuesta
            WHERE c.{columna} = :id ORDER BY c.id_cita DESC LIMIT 100
        """), {"id": identificador})).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las contrapropuestas.") from None
    return {"contrapropuestas": [dict(fila) for fila in filas]}


async def decidir_propuesta(id_cita, aceptar, identity, db, auth_db, reloj):
    try:
        fila = (await db.execute(text("""
            SELECT c.estado,c.modalidad,c.id_especialista,c.fecha_inicio,c.solicitud_vence,c.precio_centavos,
                   c.operacion_meet,c.evento_meet,c.enlace_virtual
            FROM public.cita c JOIN public.contrapropuesta_cita p ON p.id_cita_propuesta=c.id_cita
            WHERE c.id_cita=:cita AND c.id_paciente=:paciente FOR UPDATE OF c
        """), {"cita": id_cita, "paciente": identity.patient_id})).mappings().one_or_none()
        if fila is None:
            raise HTTPException(404, "Contrapropuesta no encontrada.")
        ahora = reloj()
        if (fila["estado"] != "pendiente" or fila["solicitud_vence"] is None
                or ahora >= fila["solicitud_vence"] or ahora >= fila["fecha_inicio"]):
            raise HTTPException(409, "La contrapropuesta ya no está vigente.")
        if fila["operacion_meet"] or fila["evento_meet"] or fila["enlace_virtual"]:
            raise HTTPException(409, "La contrapropuesta requiere revisión.")
        operacion = preparando = None
        if not aceptar:
            estado = "cancelada"
        elif fila["precio_centavos"] > 0:
            estado, operacion, preparando = "pendiente_pago", None, None
            vence_pago = ahora + VIGENCIA_PAGO
            cuenta = (await auth_db.execute(text("""
                SELECT c.banco, c.titular, c.clabe, c.actualizada_en
                FROM public.cuenta_transferencia_especialista c
                WHERE c.id_especialista=:especialista
            """), {"especialista": fila["id_especialista"]})).mappings().one_or_none()
        elif fila["modalidad"] == "presencial":
            estado = "confirmada"
        elif fila["modalidad"] == "virtual":
            estado, operacion, preparando = "preparando", uuid4(), ahora
        else:
            raise HTTPException(409, "La modalidad requiere revisión.")
        await db.execute(text("""
            UPDATE public.cita SET estado=:estado,solicitud_vence=NULL,
                estado_pago=CASE WHEN :requiere_pago THEN 'pendiente' ELSE estado_pago END,
                pago_vence=:pago_vence, operacion_meet=:operacion,preparando_desde=:preparando,
                transferencia_banco=:banco, transferencia_titular=:titular,
                transferencia_clabe=:clabe, transferencia_actualizada_en=:actualizada
            WHERE id_cita=:cita
        """), {"cita": id_cita, "estado": estado, "operacion": operacion,
                "preparando": preparando, "requiere_pago": estado == "pendiente_pago",
                "pago_vence": vence_pago if estado == "pendiente_pago" else None,
                "banco": cuenta["banco"] if estado == "pendiente_pago" and cuenta else None,
                "titular": cuenta["titular"] if estado == "pendiente_pago" and cuenta else None,
                "clabe": cuenta["clabe"] if estado == "pendiente_pago" and cuenta else None,
                "actualizada": cuenta["actualizada_en"] if estado == "pendiente_pago" and cuenta else None})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo registrar la decisión.") from None
    return {"id_cita": id_cita, "estado": estado}


@router.post("/contrapropuestas/{id_cita}/aceptar")
async def aceptar_propuesta(id_cita: int, identity: Patient = Depends(patient_identity),
                            db: AsyncSession = Depends(get_db), auth_db: AsyncSession = Depends(get_auth_db),
                            reloj=Depends(reloj_contrapropuestas)):
    return await decidir_propuesta(id_cita, True, identity, db, auth_db, reloj)


@router.post("/contrapropuestas/{id_cita}/rechazar")
async def rechazar_propuesta(id_cita: int, identity: Patient = Depends(patient_identity),
                             db: AsyncSession = Depends(get_db), auth_db: AsyncSession = Depends(get_auth_db),
                             reloj=Depends(reloj_contrapropuestas)):
    return await decidir_propuesta(id_cita, False, identity, db, auth_db, reloj)
