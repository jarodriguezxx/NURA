"""Solicitudes de reagenda con ambos intervalos retenidos."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.cambios_franja_estado import descartar_por_reagendas
from app.franjas import bloquear_agenda
from app.database import get_db
from app.horarios import MAX_HORARIOS, instante_actual, rango_consulta
from app.plazos_citas import VIGENCIA_SOLICITUD, puede_solicitar_cita, puede_solicitar_reagenda, vencimiento_solicitud
from app.security import AgendaIdentity, agenda_identity
from app.zonas import validar_zona_iana

router = APIRouter(prefix="/api/agenda", tags=["Reagendas"])


class NuevaReagenda(BaseModel):
    model_config = ConfigDict(extra="forbid")
    inicio_utc: datetime
    tipo: Literal["bloque", "manual"] = "bloque"

    @field_validator("inicio_utc")
    @classmethod
    def validar_instante(cls, valor):
        if valor.utcoffset() is None:
            raise ValueError("El inicio debe incluir un desplazamiento horario explícito.")
        return valor.astimezone(timezone.utc)


def reloj_reagenda():
    return instante_actual


def filtro_identidad(identity):
    if identity.role == "paciente":
        return "id_paciente", identity.patient_id
    return "id_especialista", identity.specialist_id


def validar_original(fila, identity, ahora):
    if fila["estado"] != "confirmada":
        raise HTTPException(409, "La cita original no está confirmada.")
    if fila["modalidad"] == "virtual":
        validar_evento_original(fila)
    elif fila["modalidad"] != "presencial":
        raise HTTPException(409, "La modalidad de la cita requiere revisión.")
    if not puede_solicitar_reagenda(fila["fecha_inicio"], ahora, identity.role):
        raise HTTPException(409, "La solicitud de reagenda está fuera del plazo permitido.")


def validar_evento_original(fila):
    try:
        operacion = UUID(str(fila["operacion_meet"]))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(409, "La cita virtual requiere revisión antes de reagendarse.") from None
    if (not fila["enlace_virtual"]
            or (fila["evento_meet"] and fila["evento_meet"] != "nura" + operacion.hex)):
        raise HTTPException(409, "El evento virtual requiere revisión antes de reagendarse.")
    return operacion


@router.get("/citas/{id_cita}/horarios-reagenda")
async def horarios_reagenda(
    id_cita: int,
    fecha_inicio: date = Query(),
    fecha_fin: date = Query(),
    zona_horaria: str = Query(max_length=100),
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_reagenda),
):
    try:
        inicio, fin = rango_consulta(fecha_inicio, fecha_fin, zona_horaria)
        zona = validar_zona_iana(zona_horaria)
    except (ValueError, OverflowError):
        raise HTTPException(422, "Indica una zona y un período válidos de hasta 31 días.") from None
    columna, identificador = filtro_identidad(identity)
    ahora = reloj()
    try:
        original = (await db.execute(text(f"""
            SELECT id_paciente,id_especialista,estado,modalidad,fecha_inicio,
                   operacion_meet,evento_meet,enlace_virtual,precio_centavos
            FROM public.cita WHERE id_cita=:cita AND {columna}=:id
        """), {"cita": id_cita, "id": identificador})).mappings().one_or_none()
        if original is None:
            raise HTTPException(404, "Cita no encontrada.")
        validar_original(original, identity, ahora)
        if original["modalidad"] == "presencial":
            consultorio = await db.execute(text("""
                SELECT EXISTS (SELECT 1 FROM public.consultorio_especialista WHERE id_especialista=:id)
            """), {"id": original["id_especialista"]})
            if not consultorio.scalar_one():
                raise HTTPException(409, "La especialista no tiene un consultorio configurado.")
        filas = (await db.execute(text("""
            WITH bloques AS (
                SELECT f.id_franja,f.duracion_minutos,p.inicio AS inicio_utc,
                       p.inicio + f.duracion_minutos * interval '1 minute' AS fin_utc
                FROM public.franja_disponibilidad f
                CROSS JOIN LATERAL generate_series(f.inicio_utc,
                    f.fin_utc - f.duracion_minutos * interval '1 minute',
                    f.duracion_minutos * interval '1 minute') AS p(inicio)
                WHERE f.id_especialista=:especialista AND f.reservable=true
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
            SELECT b.id_franja,b.duracion_minutos,b.inicio_utc,b.fin_utc FROM bloques b
            WHERE b.inicio_utc >= :inicio AND b.inicio_utc < :fin AND b.inicio_utc >= :corte
              AND NOT EXISTS (SELECT 1 FROM public.cita c
                  WHERE (c.id_especialista=:especialista OR c.id_paciente=:paciente)
                    AND c.estado <> 'cancelada'
                    AND c.fecha_inicio < b.fin_utc AND c.fecha_fin > b.inicio_utc)
            ORDER BY b.inicio_utc,b.id_franja LIMIT :limite
        """), {"especialista": original["id_especialista"], "paciente": original["id_paciente"],
                "inicio": inicio, "fin": fin, "corte": ahora + VIGENCIA_SOLICITUD,
                "limite": MAX_HORARIOS + 1})).mappings().all()
    except HTTPException:
        raise
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar horarios para reagenda.") from None
    if len(filas) > MAX_HORARIOS:
        raise HTTPException(422, "La consulta supera 5.000 horarios. Reduce el período.")
    return {"id_cita": id_cita, "zona_horaria": zona_horaria,
            "horarios": [{**dict(row), "inicio_local": row["inicio_utc"].astimezone(zona),
                           "fin_local": row["fin_utc"].astimezone(zona)} for row in filas]}


async def crear_reagenda(id_cita, datos, identity, db, reloj, *, confirmar=True):
    columna, identificador = filtro_identidad(identity)
    try:
        previo = (await db.execute(text(f"""
            SELECT id_paciente,id_especialista FROM public.cita
            WHERE id_cita=:cita AND {columna}=:id
        """), {"cita": id_cita, "id": identificador})).mappings().one_or_none()
        if previo is None:
            raise HTTPException(404, "Cita no encontrada.")
        if datos.tipo == "manual":
            if identity.role != "especialista":
                raise HTTPException(403, "Solo la especialista puede proponer un horario manual.")
            await bloquear_agenda(db, previo["id_especialista"])
        await db.execute(text("SELECT pg_advisory_xact_lock(73643,:id)"), {"id": previo["id_especialista"]})
        await db.execute(text("SELECT pg_advisory_xact_lock(73644,:id)"), {"id": previo["id_paciente"]})
        original = (await db.execute(text(f"""
            SELECT c.id_paciente,c.id_especialista,c.estado,c.modalidad,c.fecha_inicio,c.fecha_fin,
                   f.zona_horaria,
                   c.operacion_meet,c.evento_meet,c.enlace_virtual,c.precio_centavos,c.estado_pago,
                   c.comprobante_nombre,c.comprobante_mime,c.comprobante_archivo,c.comprobante_en,
                   c.comprobante_motivo,c.comprobante_version
            FROM public.cita c LEFT JOIN public.franja_disponibilidad f ON f.id_franja=c.id_franja
            WHERE c.id_cita=:cita AND c.{columna}=:id FOR UPDATE OF c
        """), {"cita": id_cita, "id": identificador})).mappings().one_or_none()
        if (original is None or original["id_paciente"] != previo["id_paciente"]
                or original["id_especialista"] != previo["id_especialista"]):
            raise HTTPException(404, "Cita no encontrada.")
        ahora = reloj()
        validar_original(original, identity, ahora)
        if not puede_solicitar_cita(datos.inicio_utc, ahora):
            raise HTTPException(409, "El horario propuesto requiere al menos dos horas de anticipación.")
        activa = await db.execute(text("""
            SELECT EXISTS (SELECT 1 FROM public.reagenda_cita
                           WHERE id_cita_original=:cita AND estado IN ('pendiente','preparando'))
        """), {"cita": id_cita})
        if activa.scalar_one():
            raise HTTPException(409, "La cita ya tiene una solicitud de reagenda pendiente.")
        franja = None
        if datos.tipo == "bloque":
            franja = (await db.execute(text("""
            SELECT f.id_franja,f.duracion_minutos,co.ubicacion,co.direccion
            FROM public.franja_disponibilidad f
            LEFT JOIN public.consultorio_especialista co ON co.id_especialista=f.id_especialista
            WHERE f.id_especialista=:especialista AND f.reservable=true
              AND NOT EXISTS (SELECT 1 FROM public.cambio_franja cf
                  WHERE cf.id_franja=f.id_franja AND cf.estado IN ('pendiente','revision'))
              AND f.inicio_utc <= :inicio
              AND mod(EXTRACT(EPOCH FROM (:inicio - f.inicio_utc)), f.duracion_minutos * 60)=0
              AND :inicio + f.duracion_minutos * interval '1 minute' <= f.fin_utc
              AND NOT EXISTS (SELECT 1 FROM public.disponibilidad d
                  WHERE d.id_especialista=f.id_especialista AND f.fecha BETWEEN d.fecha_inicio AND d.fecha_fin
                    AND d.dia_semana=EXTRACT(ISODOW FROM f.fecha))
              AND NOT EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
                  WHERE e.id_especialista=f.id_especialista AND e.fecha=f.fecha)
            ORDER BY f.id_franja LIMIT 1
            """), {"especialista": original["id_especialista"], "inicio": datos.inicio_utc})).mappings().one_or_none()
            if franja is None:
                raise HTTPException(409, "El horario no corresponde a un bloque disponible.")
            fin = datos.inicio_utc + timedelta(minutes=int(franja["duracion_minutos"]))
        else:
            if not original["zona_horaria"]:
                raise HTTPException(409, "No hay zona horaria conocida para validar la propuesta manual.")
            fin = datos.inicio_utc + (original["fecha_fin"] - original["fecha_inicio"])
            zona = validar_zona_iana(original["zona_horaria"])
            fecha_inicio = datos.inicio_utc.astimezone(zona).date()
            fecha_fin = (fin - timedelta(microseconds=1)).astimezone(zona).date()
            conflicto = (await db.execute(text("""
                SELECT EXISTS (SELECT 1 FROM public.franja_disponibilidad f
                    WHERE f.id_especialista=:id AND f.inicio_utc < :fin AND f.fin_utc > :inicio)
                  OR EXISTS (SELECT 1 FROM public.disponibilidad d
                    WHERE d.id_especialista=:id AND d.fecha_inicio <= :fecha_fin
                      AND d.fecha_fin >= :fecha_inicio)
                  OR EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
                    WHERE e.id_especialista=:id AND e.fecha BETWEEN :fecha_inicio AND :fecha_fin)
            """), {"id": original["id_especialista"], "inicio": datos.inicio_utc, "fin": fin,
                    "fecha_inicio": fecha_inicio, "fecha_fin": fecha_fin})).scalar_one()
            if conflicto:
                raise HTTPException(409, "La propuesta manual se cruza con disponibilidad o datos anteriores.")

        if original["modalidad"] == "presencial":
            if franja is None:
                consultorio = (await db.execute(text("""
                    SELECT ubicacion,direccion FROM public.consultorio_especialista WHERE id_especialista=:id
                """), {"id": original["id_especialista"]})).mappings().one_or_none()
                if consultorio is None:
                    raise HTTPException(409, "La especialista no tiene un consultorio configurado.")
                franja = consultorio
            if not franja["ubicacion"] or not franja["direccion"]:
                raise HTTPException(409, "La especialista no tiene un consultorio configurado.")
        ubicacion = franja["ubicacion"] if original["modalidad"] == "presencial" else None
        direccion = franja["direccion"] if original["modalidad"] == "presencial" else None
        propuesta = (await db.execute(text("""
            INSERT INTO public.cita
                (id_paciente,id_especialista,id_franja,fecha_inicio,fecha_fin,modalidad,estado,
                 ubicacion,direccion,solicitud_vence,precio_centavos)
            VALUES (:paciente,:especialista,:franja,:inicio,:fin,:modalidad,'pendiente',
                    :ubicacion,:direccion,:vence,:precio)
            ON CONFLICT DO NOTHING RETURNING id_cita
        """), {"paciente": original["id_paciente"], "especialista": original["id_especialista"],
                 "franja": franja["id_franja"] if franja and "id_franja" in franja else None,
                 "inicio": datos.inicio_utc, "fin": fin,
                "modalidad": original["modalidad"], "ubicacion": ubicacion, "direccion": direccion,
                "vence": vencimiento_solicitud(ahora), "precio": original["precio_centavos"]})).scalar_one_or_none()
        if propuesta is None:
            raise HTTPException(409, "El horario propuesto ya no está disponible.")
        reagenda = (await db.execute(text("""
            INSERT INTO public.reagenda_cita (id_cita_original,id_cita_propuesta,solicitante,creada_en)
            VALUES (:original,:propuesta,:solicitante,:ahora)
            ON CONFLICT (id_cita_original) WHERE estado IN ('pendiente','preparando') DO NOTHING
            RETURNING id_reagenda
        """), {"original": id_cita, "propuesta": propuesta,
                "solicitante": identity.role, "ahora": ahora})).scalar_one_or_none()
        if reagenda is None:
            raise HTTPException(409, "La cita ya tiene una solicitud de reagenda pendiente.")
        if confirmar:
            await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError, OverflowError):
        await db.rollback()
        raise HTTPException(503, "No se pudo registrar la solicitud de reagenda.") from None
    return {"id_reagenda": reagenda, "id_cita_original": id_cita,
            "id_cita_propuesta": propuesta, "estado": "pendiente",
            "solicitud_vence": vencimiento_solicitud(ahora)}


@router.post("/citas/{id_cita}/reagendas", status_code=201)
async def solicitar_reagenda(
    id_cita: int,
    datos: NuevaReagenda,
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_reagenda),
):
    return await crear_reagenda(id_cita, datos, identity, db, reloj)


@router.get("/reagendas")
async def listar_reagendas(identity: AgendaIdentity = Depends(agenda_identity),
                           db: AsyncSession = Depends(get_db)):
    columna, identificador = filtro_identidad(identity)
    try:
        filas = (await db.execute(text(f"""
            SELECT r.id_reagenda,r.id_cita_original,r.id_cita_propuesta,r.solicitante,r.estado,r.creada_en,
                   original.estado AS estado_cita_original,
                   original.fecha_inicio AS inicio_cita_original,
                   original.fecha_fin AS fin_cita_original,
                   original.estado_pago AS pago_cita_original,
                   a.id_cambio,original.id_especialista,propuesta.modalidad,
                   propuesta.fecha_inicio AS inicio_utc,propuesta.fecha_fin AS fin_utc,
                   propuesta.solicitud_vence,propuesta.ubicacion,propuesta.direccion
            FROM public.reagenda_cita r
            JOIN public.cita original ON original.id_cita=r.id_cita_original
            JOIN public.cita propuesta ON propuesta.id_cita=r.id_cita_propuesta
                AND propuesta.id_paciente=original.id_paciente
                AND propuesta.id_especialista=original.id_especialista
            LEFT JOIN public.cambio_franja_cita a ON a.id_reagenda=r.id_reagenda
            WHERE original.{columna}=:id ORDER BY r.id_reagenda DESC LIMIT 100
        """), {"id": identificador})).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las reagendas.") from None
    return {"reagendas": [dict(fila) for fila in filas]}


async def decidir_reagenda(id_reagenda, aceptar, identity, db, reloj):
    columna, identificador = filtro_identidad(identity)
    try:
        previo = (await db.execute(text(f"""
            SELECT r.id_cita_original,r.id_cita_propuesta FROM public.reagenda_cita r
            JOIN public.cita original ON original.id_cita=r.id_cita_original
            WHERE r.id_reagenda=:reagenda AND original.{columna}=:id
        """), {"reagenda": id_reagenda, "id": identificador})).mappings().one_or_none()
        if previo is None:
            raise HTTPException(404, "Reagenda no encontrada.")
        citas = (await db.execute(text("""
            SELECT id_cita,id_paciente,id_especialista,estado,modalidad,fecha_inicio,solicitud_vence,
                   operacion_meet,evento_meet,enlace_virtual,precio_centavos,estado_pago,
                   comprobante_nombre,comprobante_mime,comprobante_archivo,comprobante_en,
                   comprobante_motivo,comprobante_version
            FROM public.cita WHERE id_cita IN (:original,:propuesta) ORDER BY id_cita FOR UPDATE
        """), {"original": previo["id_cita_original"], "propuesta": previo["id_cita_propuesta"]})).mappings().all()
        por_id = {fila["id_cita"]: fila for fila in citas}
        original, propuesta = por_id.get(previo["id_cita_original"]), por_id.get(previo["id_cita_propuesta"])
        if original is None or propuesta is None or original[columna] != identificador:
            raise HTTPException(404, "Reagenda no encontrada.")
        reagenda = (await db.execute(text("""
            SELECT estado,solicitante FROM public.reagenda_cita
            WHERE id_reagenda=:id FOR UPDATE
        """), {"id": id_reagenda})).mappings().one_or_none()
        ahora = reloj()
        if reagenda is None or reagenda["estado"] != "pendiente":
            raise HTTPException(409, "La solicitud de reagenda ya no está pendiente.")
        if reagenda["solicitante"] == identity.role:
            raise HTTPException(403, "Solo la otra parte puede decidir la solicitud.")
        grupo = (await db.execute(text("""
            SELECT cf.estado FROM public.cambio_franja_cita a
            JOIN public.cambio_franja cf ON cf.id_cambio=a.id_cambio
            WHERE a.id_reagenda=:id FOR UPDATE OF cf
        """), {"id": id_reagenda})).mappings().one_or_none()
        if grupo is not None and grupo["estado"] != "pendiente":
            raise HTTPException(409, "El cambio de franja asociado ya no está pendiente.")
        if (original["estado"] != "confirmada" or original["modalidad"] not in ("presencial", "virtual")
                or propuesta["estado"] != "pendiente" or propuesta["modalidad"] != original["modalidad"]
                or propuesta["id_paciente"] != original["id_paciente"]
                or propuesta["id_especialista"] != original["id_especialista"]
                or propuesta["solicitud_vence"] is None or ahora >= propuesta["solicitud_vence"]
                or ahora >= original["fecha_inicio"] or ahora >= propuesta["fecha_inicio"]):
            raise HTTPException(409, "La solicitud de reagenda ya no está vigente.")
        if propuesta["operacion_meet"] or propuesta["evento_meet"] or propuesta["enlace_virtual"]:
            raise HTTPException(409, "La propuesta requiere revisión.")
        if original["modalidad"] == "virtual":
            validar_evento_original(original)
        es_virtual_aceptada = aceptar and original["modalidad"] == "virtual"
        if aceptar and original["estado_pago"] == "confirmado":
            # El mismo pago pasa a la nueva cita solo al aceptar la reagenda.
            await db.execute(text("""
                UPDATE public.cita SET estado_pago='transferido', comprobante_archivo=NULL
                WHERE id_cita=:original
            """), {"original": previo["id_cita_original"]})
            await db.execute(text("""
                UPDATE public.cita SET estado_pago='confirmado',
                    comprobante_nombre=:nombre, comprobante_mime=:mime, comprobante_archivo=:archivo,
                    comprobante_en=:recibido, comprobante_motivo=:motivo,
                    comprobante_version=:version, precio_centavos=:precio
                WHERE id_cita=:propuesta
            """), {"propuesta": previo["id_cita_propuesta"],
                    "nombre": original["comprobante_nombre"], "mime": original["comprobante_mime"],
                    "archivo": original["comprobante_archivo"], "recibido": original["comprobante_en"],
                    "motivo": original["comprobante_motivo"], "version": original["comprobante_version"],
                    "precio": original["precio_centavos"]})
        if aceptar and not es_virtual_aceptada:
            await db.execute(text("UPDATE public.cita SET estado='cancelada' WHERE id_cita=:id"),
                             {"id": previo["id_cita_original"]})
        await db.execute(text("""
            UPDATE public.cita SET estado=:estado,solicitud_vence=NULL,
                operacion_meet=:operacion,preparando_desde=:preparando WHERE id_cita=:id
        """), {"id": previo["id_cita_propuesta"],
                "estado": "preparando" if es_virtual_aceptada else "confirmada" if aceptar else "cancelada",
                "operacion": uuid4() if es_virtual_aceptada else None,
                "preparando": ahora if es_virtual_aceptada else None})
        estado = "preparando" if es_virtual_aceptada else "aceptada" if aceptar else "rechazada"
        await db.execute(text("UPDATE public.reagenda_cita SET estado=:estado WHERE id_reagenda=:id"),
                         {"estado": estado, "id": id_reagenda})
        if not aceptar:
            await descartar_por_reagendas(db, [id_reagenda])
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo registrar la decisión de reagenda.") from None
    return {"id_reagenda": id_reagenda, "id_cita_original": previo["id_cita_original"],
            "id_cita_propuesta": previo["id_cita_propuesta"], "estado": estado}


@router.post("/reagendas/{id_reagenda}/aceptar")
async def aceptar_reagenda(id_reagenda: int, identity: AgendaIdentity = Depends(agenda_identity),
                          db: AsyncSession = Depends(get_db), reloj=Depends(reloj_reagenda)):
    return await decidir_reagenda(id_reagenda, True, identity, db, reloj)


@router.post("/reagendas/{id_reagenda}/rechazar")
async def rechazar_reagenda(id_reagenda: int, identity: AgendaIdentity = Depends(agenda_identity),
                           db: AsyncSession = Depends(get_db), reloj=Depends(reloj_reagenda)):
    return await decidir_reagenda(id_reagenda, False, identity, db, reloj)
