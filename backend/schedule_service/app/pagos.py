"""Tarifas y revisión manual de pagos privados de citas."""
from app.upload_limits import upload_limit
from pathlib import PurePosixPath
from typing import Literal
from urllib.parse import quote
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.database import get_auth_db
from app.plazos_citas import VIGENCIA_PAGO
from app.security import Patient, Specialist, patient_identity, specialist_identity

router = APIRouter(prefix="/api/agenda", tags=["Pagos de citas"])
MAX_COMPROBANTE = upload_limit(10)
FIRMAS = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff", "application/pdf": b"%PDF-"}
EXTENSIONES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".pdf": "application/pdf"}


def _cabeceras_privadas(response: Response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"


class Tarifa(BaseModel):
    precio_centavos: int = Field(ge=0, le=99_999_999)


class DecisionPago(BaseModel):
    accion: Literal["confirmar", "pedir_otro"]
    version: int = Field(ge=1)
    motivo: str | None = Field(default=None, max_length=500)


def _transferencia(id_cita, cita, cuenta):
    snapshot = (cita["transferencia_banco"], cita["transferencia_titular"],
                cita["transferencia_clabe"], cita["transferencia_actualizada_en"])
    tiene_snapshot = all(snapshot[:3]) and snapshot[3] is not None
    vigente = (cuenta["banco"], cuenta["titular"], cuenta["clabe"], cuenta["actualizada_en"]) if cuenta else ("", "", "", None)
    banco, titular, clabe, actualizada_en = snapshot if tiene_snapshot else vigente
    if not banco or not titular or not clabe or len(clabe) != 18 or not clabe.isascii() or not clabe.isdigit():
        return None
    if tiene_snapshot:
        cambio = bool(cuenta and vigente != snapshot)
    else:
        cambio = bool(cuenta and cuenta["actualizada_en"] and cuenta["actualizada_en"] > cita["fecha_creacion"])
    return {
        "banco": banco, "titular": titular, "clabe": clabe,
        "referencia": f"NURA-CITA-{id_cita}",
        "datos_cambiaron": cambio,
        "sin_snapshot": not tiene_snapshot,
        "actualizada_en": actualizada_en,
    }


@router.get("/tarifa")
async def consultar_tarifa(response: Response, identity: Specialist = Depends(specialist_identity),
                           db: AsyncSession = Depends(get_db)):
    _cabeceras_privadas(response)
    try:
        row = (await db.execute(text("""
            SELECT precio_centavos, actualizada_en FROM public.tarifa_especialista
            WHERE id_especialista=:id
        """), {"id": identity.specialist_id})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar la tarifa. Verifica la migración 019 de agenda.") from None
    return {"precio_centavos": row["precio_centavos"] if row else None,
            "actualizada_en": row["actualizada_en"] if row else None}


@router.put("/tarifa")
async def guardar_tarifa(datos: Tarifa, response: Response,
                         identity: Specialist = Depends(specialist_identity), db: AsyncSession = Depends(get_db)):
    _cabeceras_privadas(response)
    try:
        row = (await db.execute(text("""
            INSERT INTO public.tarifa_especialista (id_especialista, precio_centavos)
            VALUES (:id, :precio)
            ON CONFLICT (id_especialista) DO UPDATE
            SET precio_centavos=EXCLUDED.precio_centavos, actualizada_en=statement_timestamp()
            RETURNING precio_centavos, actualizada_en
        """), {"id": identity.specialist_id, "precio": datos.precio_centavos})).mappings().one()
        await db.commit()
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo guardar la tarifa.") from None
    return dict(row)


@router.get("/pagos")
async def listar_pagos(response: Response, identity: Specialist = Depends(specialist_identity),
                       db: AsyncSession = Depends(get_db)):
    _cabeceras_privadas(response)
    try:
        rows = (await db.execute(text("""
            SELECT id_cita, id_paciente, fecha_inicio, modalidad, precio_centavos,
                   estado_pago, pago_vence, comprobante_nombre, comprobante_mime,
                   comprobante_en, comprobante_version, comprobante_motivo
            FROM public.cita
            WHERE id_especialista=:id AND estado='pendiente_pago'
            ORDER BY comprobante_en NULLS FIRST, pago_vence, id_cita
            LIMIT 100
        """), {"id": identity.specialist_id})).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar los pagos.") from None
    return {"pagos": [dict(row) for row in rows]}


@router.get("/citas/{id_cita}/pago")
async def estado_pago(id_cita: int, response: Response, identity: Patient = Depends(patient_identity),
                      db: AsyncSession = Depends(get_db), auth_db: AsyncSession = Depends(get_auth_db)):
    _cabeceras_privadas(response)
    try:
        row = (await db.execute(text("""
            SELECT id_cita, id_especialista, fecha_creacion, precio_centavos, estado_pago, pago_vence, comprobante_nombre,
                   comprobante_mime, comprobante_en, comprobante_version, comprobante_motivo,
                   transferencia_banco, transferencia_titular, transferencia_clabe, transferencia_actualizada_en
            FROM public.cita WHERE id_cita=:cita AND id_paciente=:paciente
        """), {"cita": id_cita, "paciente": identity.patient_id})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el pago.") from None
    if row is None:
        raise HTTPException(404, "Cita no encontrada.")
    data = dict(row)
    try:
        cuenta = (await auth_db.execute(text("""
            SELECT banco, titular, clabe, actualizada_en
            FROM public.cuenta_transferencia_especialista WHERE id_especialista=:id
        """), {"id": data["id_especialista"]})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar los datos de transferencia.") from None
    data["transferencia"] = (_transferencia(id_cita, data, cuenta)
                             if data["estado_pago"] in ("pendiente", "reemplazo") else None)
    data.pop("id_especialista", None)
    data.pop("fecha_creacion", None)
    data.pop("transferencia_banco", None)
    data.pop("transferencia_titular", None)
    data.pop("transferencia_clabe", None)
    data.pop("transferencia_actualizada_en", None)
    return data


async def _leer_comprobante(archivo: UploadFile):
    nombre = PurePosixPath((archivo.filename or "comprobante").replace("\\", "/")).name.strip()
    if not nombre or len(nombre) > 255:
        raise HTTPException(422, "El nombre del comprobante no es válido.")
    mime = EXTENSIONES.get(PurePosixPath(nombre).suffix.lower())
    if mime is None or archivo.content_type != mime:
        raise HTTPException(422, "Adjunta una imagen PNG/JPG o un PDF con formato válido.")
    contenido = await archivo.read(MAX_COMPROBANTE + 1)
    if len(contenido) > MAX_COMPROBANTE:
        raise HTTPException(413, f"El comprobante supera {MAX_COMPROBANTE // (1024 * 1024)} MB.")
    if not contenido.startswith(FIRMAS[mime]):
        raise HTTPException(422, "El contenido no coincide con el formato del comprobante.")
    return nombre, mime, contenido


@router.post("/citas/{id_cita}/pago/comprobante", status_code=201)
async def adjuntar_comprobante(id_cita: int, response: Response, archivo: UploadFile = File(...),
                               identity: Patient = Depends(patient_identity),
                               db: AsyncSession = Depends(get_db)):
    _cabeceras_privadas(response)
    nombre, mime, contenido = await _leer_comprobante(archivo)
    try:
        row = (await db.execute(text("""
            SELECT estado, estado_pago, pago_vence FROM public.cita
            WHERE id_cita=:cita AND id_paciente=:paciente FOR UPDATE
        """), {"cita": id_cita, "paciente": identity.patient_id})).mappings().one_or_none()
        if row is None:
            raise HTTPException(404, "Cita no encontrada.")
        if (row["estado"] != "pendiente_pago" or row["estado_pago"] not in ("pendiente", "reemplazo")
                or row["pago_vence"] is None or row["pago_vence"] <= (await db.execute(
                    text("SELECT statement_timestamp()"))).scalar_one()):
            raise HTTPException(409, "La cita no espera un comprobante o el plazo de pago venció.")
        received = (await db.execute(text("""
            UPDATE public.cita SET estado_pago='revision', comprobante_nombre=:nombre,
                comprobante_mime=:mime, comprobante_archivo=:archivo,
                comprobante_en=statement_timestamp(), comprobante_motivo=NULL,
                comprobante_version=comprobante_version+1
            WHERE id_cita=:cita RETURNING comprobante_en, comprobante_version
        """), {"cita": id_cita, "nombre": nombre, "mime": mime, "archivo": contenido})).mappings().one()
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo guardar el comprobante.") from None
    return {"id_cita": id_cita, "estado_pago": "revision", "comprobante_nombre": nombre, **dict(received)}


@router.get("/citas/{id_cita}/pago/comprobante/{version}")
async def descargar_comprobante(id_cita: int, version: int,
                                identity: Specialist = Depends(specialist_identity),
                                db: AsyncSession = Depends(get_db)):
    try:
        row = (await db.execute(text("""
            SELECT comprobante_nombre, comprobante_mime, comprobante_archivo
            FROM public.cita WHERE id_cita=:cita AND id_especialista=:especialista
              AND estado='pendiente_pago' AND estado_pago='revision'
              AND comprobante_version=:version
        """), {"cita": id_cita, "especialista": identity.specialist_id,
                "version": version})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el comprobante.") from None
    if row is None:
        raise HTTPException(404, "No encontramos ese comprobante para revisión.")
    return Response(row["comprobante_archivo"], media_type=row["comprobante_mime"], headers={
        "Cache-Control": "no-store", "Content-Disposition": f"attachment; filename*=UTF-8''{quote(row['comprobante_nombre'], safe='')}",
        "X-Content-Type-Options": "nosniff",
    })


@router.patch("/citas/{id_cita}/pago")
async def resolver_pago(id_cita: int, decision: DecisionPago,
                        response: Response,
                        identity: Specialist = Depends(specialist_identity),
                        db: AsyncSession = Depends(get_db)):
    _cabeceras_privadas(response)
    motivo = (decision.motivo or "").strip()
    if decision.accion == "pedir_otro" and not motivo:
        raise HTTPException(422, "Indica por qué necesitas otro comprobante.")
    try:
        row = (await db.execute(text("""
                SELECT estado, estado_pago, modalidad, pago_vence, precio_centavos,
                   comprobante_version, operacion_meet, evento_meet, enlace_virtual
            FROM public.cita WHERE id_cita=:cita AND id_especialista=:especialista FOR UPDATE
        """), {"cita": id_cita, "especialista": identity.specialist_id})).mappings().one_or_none()
        if row is None:
            raise HTTPException(404, "Pago no encontrado.")
        now = (await db.execute(text("SELECT statement_timestamp()"))).scalar_one()
        if (row["estado"] != "pendiente_pago" or row["estado_pago"] != "revision"
                or row["comprobante_version"] != decision.version or row["pago_vence"] <= now):
            raise HTTPException(409, "El comprobante cambió, venció o ya fue revisado.")
        if row["operacion_meet"] or row["evento_meet"] or row["enlace_virtual"]:
            raise HTTPException(409, "La cita requiere revisión antes de resolver el pago.")
        if decision.accion == "pedir_otro":
            await db.execute(text("""
                UPDATE public.cita SET estado_pago='reemplazo', comprobante_motivo=:motivo,
                    pago_vence=:vence WHERE id_cita=:cita
            """), {"motivo": motivo, "vence": now + VIGENCIA_PAGO, "cita": id_cita})
            result = {"id_cita": id_cita, "estado": "Requiere otro comprobante"}
        else:
            if row["modalidad"] == "virtual":
                estado, operacion, preparando = "preparando", uuid4(), now
            elif row["modalidad"] == "presencial":
                estado, operacion, preparando = "confirmada", None, None
            else:
                raise HTTPException(409, "La modalidad de la cita requiere revisión.")
            await db.execute(text("""
                UPDATE public.cita SET estado=:estado, estado_pago='confirmado', pago_vence=NULL,
                    comprobante_motivo=NULL, operacion_meet=:operacion, preparando_desde=:preparando
                WHERE id_cita=:cita
            """), {"estado": estado, "operacion": operacion, "preparando": preparando, "cita": id_cita})
            result = {"id_cita": id_cita, "estado": estado}
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo resolver el pago.") from None
    return result
