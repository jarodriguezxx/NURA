"""Manual review of transfer receipts for reserved activity places."""
import os
from typing import Literal
from urllib.parse import quote

from fastapi import HTTPException, Response
from pydantic import BaseModel, Field

from app.modules.talleres.database import connection
from app.modules.talleres.service import (
    ESTADO_SOLICITUD, HORAS_RESERVA_PAGO, _archivo_permitido, _buscar_taller,
    _especialista, _leer, _paciente,
)

_PUEDE_ADJUNTAR = ("Pendiente de pago", "Requiere otro comprobante")
_FIRMAS = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff", "application/pdf": b"%PDF-"}


class DecisionPago(BaseModel):
    accion: Literal["confirmar", "pedir_otro"]
    version: int = Field(ge=1)
    motivo: str | None = Field(default=None, max_length=500)


def _transferencia(id_taller, id_inscripcion):
    banco = os.getenv("ACTIVIDADES_TRANSFERENCIA_BANCO", "").strip()
    titular = os.getenv("ACTIVIDADES_TRANSFERENCIA_TITULAR", "").strip()
    clabe = os.getenv("ACTIVIDADES_TRANSFERENCIA_CLABE", "").strip()
    if not banco or not titular or len(clabe) != 18 or not (clabe.isascii() and clabe.isdigit()):
        return None
    return {"banco": banco, "titular": titular, "clabe": clabe,
            "referencia": f"NURA-{id_taller}-{id_inscripcion}"}


def _buscar_pago(conn, id_taller, id_paciente):
    return conn.execute(
        f"SELECT i.id_inscripcion, {ESTADO_SOLICITUD} AS solicitud, i.inscrita_por, "
        "i.reserva_pago_hasta, i.pago_desde, (i.pago_desde IS NULL OR i.pago_desde <= statement_timestamp()) AS pago_abierto, i.precio_reservado_centavos, i.comprobante_nombre, "
        "i.comprobante_motivo, i.comprobante_en, i.comprobante_version "
        "FROM public.taller_inscripcion i WHERE i.id_taller = %s AND i.id_paciente = %s",
        (id_taller, id_paciente),
    ).fetchone()


def estado_pago(credentials, id_taller):
    paciente = _paciente(credentials)
    with connection() as conn:
        pago = _buscar_pago(conn, id_taller, paciente["id_usuario"])
    if not pago or pago["reserva_pago_hasta"] is None:
        raise HTTPException(404, "No encontramos una reserva de pago para esta actividad.")
    return {"solicitud": pago["solicitud"], "reserva_pago_hasta": pago["reserva_pago_hasta"],
            "pago_desde": pago["pago_desde"], "pago_abierto": pago["pago_abierto"],
            "precio_reservado_centavos": pago["precio_reservado_centavos"],
            "comprobante_nombre": pago["comprobante_nombre"], "comprobante_en": pago["comprobante_en"],
            "motivo": pago["comprobante_motivo"],
            "transferencia": _transferencia(id_taller, pago["id_inscripcion"])
            if pago["solicitud"] in _PUEDE_ADJUNTAR else None}


def adjuntar_comprobante(credentials, id_taller, archivo):
    paciente = _paciente(credentials)
    nombre, mime = _archivo_permitido(archivo)
    contenido = _leer(archivo)
    if not contenido.startswith(_FIRMAS[mime]):
        raise HTTPException(422, "El contenido no coincide con el formato del comprobante.")
    with connection() as conn:
        if _buscar_taller(id_taller, conn, lock=True) is None:
            raise HTTPException(404, "La actividad ya no existe.")
        pago = _buscar_pago(conn, id_taller, paciente["id_usuario"])
        if not pago or pago["solicitud"] not in _PUEDE_ADJUNTAR:
            raise HTTPException(409, "Necesitas una reserva vigente que esté esperando un comprobante.")
        if not pago['pago_abierto']:
            raise HTTPException(409, 'El periodo de pago todavía no comienza. Consulta la fecha de apertura.')
        recibido = conn.execute(
            "UPDATE public.taller_inscripcion SET comprobante_estado = 'revision', comprobante_nombre = %s, "
            "comprobante_mime = %s, comprobante_archivo = %s, comprobante_en = statement_timestamp(), "
            "comprobante_motivo = NULL, comprobante_version = comprobante_version + 1 "
            "WHERE id_inscripcion = %s AND reserva_pago_hasta > statement_timestamp() "
            "RETURNING comprobante_en",
            (nombre, mime, contenido, pago["id_inscripcion"]),
        ).fetchone()
        if not recibido:
            raise HTTPException(409, "El plazo de tu reserva venció. Solicita acceso de nuevo si hay lugares.")
    return {"solicitud": "Pago en revisión", "comprobante_nombre": nombre, **recibido}


def descargar_comprobante(credentials, id_taller, id_paciente, version):
    especialista = _especialista(credentials)
    with connection() as conn:
        archivo = conn.execute(
            "SELECT i.comprobante_nombre, i.comprobante_mime, i.comprobante_archivo "
            "FROM public.taller_inscripcion i JOIN public.taller t ON t.id_taller = i.id_taller "
            "WHERE i.id_taller = %s AND i.id_paciente = %s AND i.comprobante_version = %s "
            "AND i.comprobante_estado = 'revision' AND (i.inscrita_por = %s OR t.creada_por = %s)",
            (id_taller, id_paciente, version, especialista["id_usuario"], especialista["id_usuario"]),
        ).fetchone()
    if not archivo:
        raise HTTPException(404, "No encontramos ese comprobante para revisión.")
    nombre = quote(archivo["comprobante_nombre"], safe="")
    return Response(archivo["comprobante_archivo"], media_type=archivo["comprobante_mime"], headers={
        "Cache-Control": "no-store",
        "Content-Disposition": f"attachment; filename*=UTF-8''{nombre}",
        "X-Content-Type-Options": "nosniff",
    })


def resolver_pago(credentials, id_taller, id_paciente, decision):
    especialista = _especialista(credentials)
    motivo = (decision.motivo or "").strip()
    if decision.accion == "pedir_otro" and not motivo:
        raise HTTPException(422, "Indica por qué necesitas otro comprobante.")
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn, lock=True)
        pago = _buscar_pago(conn, id_taller, id_paciente) if taller else None
        if not pago or especialista["id_usuario"] not in (taller["creada_por"], pago["inscrita_por"]):
            raise HTTPException(404, "No encontramos ese pago para revisión.")
        if pago["solicitud"] != "Pago en revisión" or pago["comprobante_version"] != decision.version:
            raise HTTPException(409, "El comprobante cambió o ya fue revisado. Actualiza la lista de pagos.")
        if decision.accion == "confirmar":
            conn.execute(
                "UPDATE public.taller_inscripcion SET estado = 'Aceptada', comprobante_estado = 'confirmado' "
                "WHERE id_inscripcion = %s", (pago["id_inscripcion"],),
            )
            return {"solicitud": "Aceptada"}
        resultado = conn.execute(
            "UPDATE public.taller_inscripcion SET comprobante_estado = 'reemplazo', comprobante_motivo = %s, "
            "reserva_pago_hasta = CASE WHEN pago_desde IS NOT NULL THEN reserva_pago_hasta ELSE statement_timestamp() + %s * interval '1 hour' END WHERE id_inscripcion = %s "
            "RETURNING reserva_pago_hasta > statement_timestamp() AS vigente",
            (motivo, HORAS_RESERVA_PAGO, pago["id_inscripcion"]),
        ).fetchone()
    return {"solicitud": "Requiere otro comprobante" if resultado['vigente'] else "Reserva vencida"}
