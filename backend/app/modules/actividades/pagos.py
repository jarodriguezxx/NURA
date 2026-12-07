"""Manual review of transfer receipts for reserved activity places."""
from typing import Literal
from urllib.parse import quote

from fastapi import HTTPException, Response
from pydantic import BaseModel, Field

from app.modules.talleres.database import connection
from app.modules.talleres.service import (
    ESTADO_SOLICITUD, HORAS_RESERVA_PAGO, _archivo_permitido, _buscar_taller,
    _especialista, _leer, _paciente, _regenerar_dossier, _limite_pago_efectivo,
    _actividad_sin_margen_pago,
)

_PUEDE_ADJUNTAR = ("Pendiente de pago", "Requiere otro comprobante")
_FIRMAS = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff", "application/pdf": b"%PDF-"}


class DecisionPago(BaseModel):
    accion: Literal["confirmar", "pedir_otro"]
    version: int = Field(ge=1)
    motivo: str | None = Field(default=None, max_length=500)


def _transferencia(id_taller, id_inscripcion, pago):
    snapshot = (pago["transferencia_banco"], pago["transferencia_titular"],
                pago["transferencia_clabe"], pago["transferencia_actualizada_en"])
    tiene_snapshot = all(snapshot[:3]) and snapshot[3] is not None
    vigente = (pago["banco_actual"], pago["titular_actual"],
               pago["clabe_actual"], pago["actualizada_en_actual"])
    banco, titular, clabe, actualizada_en = snapshot if tiene_snapshot else vigente
    if not banco or not titular or not clabe or len(clabe) != 18 or not (clabe.isascii() and clabe.isdigit()):
        return None
    if tiene_snapshot:
        cambio = bool(vigente[3] and vigente != snapshot)
    else:
        cambio = bool(vigente[3] and pago["inscrita_en"] and vigente[3] > pago["inscrita_en"])
    return {
        "banco": banco, "titular": titular, "clabe": clabe,
        "referencia": f"NURA-{id_taller}-{id_inscripcion}",
        "datos_cambiaron": cambio,
        "sin_snapshot": not tiene_snapshot,
        "actualizada_en": actualizada_en,
    }


def _buscar_pago(conn, id_taller, id_paciente):
    return conn.execute(
        f"SELECT i.id_inscripcion, {ESTADO_SOLICITUD} AS solicitud, i.inscrita_por, "
        "i.reserva_pago_hasta, i.pago_desde, (i.pago_desde IS NULL OR i.pago_desde <= statement_timestamp()) AS pago_abierto, i.precio_reservado_centavos, i.comprobante_nombre, "
        "i.comprobante_motivo, i.comprobante_en, i.comprobante_version, i.comprobante_estado, i.inscrita_en, "
        "i.transferencia_banco, i.transferencia_titular, i.transferencia_clabe, i.transferencia_actualizada_en, "
        "t.confirmacion_automatica, t.fecha_inicio, t.fecha_fin, t.hora_inicio, t.calendario, t.fecha_pago_inicio, t.fecha_pago_fin, t.precio_centavos, "
        "COALESCE(c.banco, '') AS banco_actual, COALESCE(c.titular, '') AS titular_actual, "
        "COALESCE(c.clabe, '') AS clabe_actual, c.actualizada_en AS actualizada_en_actual "
        "FROM public.taller_inscripcion i JOIN public.taller t ON t.id_taller=i.id_taller "
        "LEFT JOIN public.especialistas e ON e.id_usuario=t.creada_por "
        "LEFT JOIN public.cuenta_transferencia_especialista c ON c.id_especialista=e.id_especialista "
        "WHERE i.id_taller = %s AND i.id_paciente = %s",
        (id_taller, id_paciente),
    ).fetchone()


def _limite_efectivo_reserva(pago):
    origen = pago.get("inscrita_en")
    limite = _limite_pago_efectivo(pago, origen=origen)
    reserva = pago.get("reserva_pago_hasta")
    if reserva is not None and getattr(reserva, 'tzinfo', None) is None:
        from datetime import timezone as _tz
        reserva = reserva.replace(tzinfo=_tz.utc)
    if reserva is not None and reserva < limite:
        limite = reserva
    return limite


def estado_pago(credentials, id_taller):
    paciente = _paciente(credentials)
    with connection() as conn:
        pago = _buscar_pago(conn, id_taller, paciente["id_usuario"])
    if not pago or pago["reserva_pago_hasta"] is None:
        raise HTTPException(404, "No encontramos una reserva de pago para esta actividad.")
    limite = _limite_efectivo_reserva(pago)
    ahora = __import__('datetime').datetime.now(__import__('datetime').timezone.utc)
    pago_abierto = bool(pago["pago_abierto"]) and ahora < limite
    solicitud = pago["solicitud"]
    if solicitud in ("Pendiente de pago", "Requiere otro comprobante") and ahora >= limite and pago.get("comprobante_estado") != "revision":
        solicitud = "Reserva vencida"
        pago_abierto = False
    return {"solicitud": solicitud, "reserva_pago_hasta": limite,
            "pago_desde": pago["pago_desde"], "pago_abierto": pago_abierto,
            "precio_reservado_centavos": pago["precio_reservado_centavos"],
            "confirmacion_automatica": pago["confirmacion_automatica"],
            "comprobante_nombre": pago["comprobante_nombre"], "comprobante_en": pago["comprobante_en"],
            "comprobante_estado": pago["comprobante_estado"],
            "motivo": pago["comprobante_motivo"],
             "transferencia": _transferencia(id_taller, pago["id_inscripcion"], pago)
            if solicitud in _PUEDE_ADJUNTAR else None}


def adjuntar_comprobante(credentials, id_taller, archivo):
    paciente = _paciente(credentials)
    nombre, mime = _archivo_permitido(archivo)
    contenido = _leer(archivo)
    if not contenido.startswith(_FIRMAS[mime]):
        raise HTTPException(422, "El contenido no coincide con el formato del comprobante.")
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn, lock=True)
        if taller is None:
            raise HTTPException(404, "La actividad ya no existe.")
        pago = _buscar_pago(conn, id_taller, paciente["id_usuario"])
        if not pago or pago["solicitud"] not in _PUEDE_ADJUNTAR:
            raise HTTPException(409, "Necesitas una reserva vigente que esté esperando un comprobante.")
        if not pago['pago_abierto']:
            raise HTTPException(409, 'El periodo de pago todavía no comienza. Consulta la fecha de apertura.')
        if _actividad_sin_margen_pago(taller):
            raise HTTPException(409, 'Esta actividad ya no admite comprobantes porque faltan menos de 3 horas para iniciar o ya inició.')
        limite = _limite_pago_efectivo(taller)
        reserva = pago.get('reserva_pago_hasta')
        if reserva is not None and getattr(reserva, 'tzinfo', None) is None:
            from datetime import timezone as _tz
            reserva = reserva.replace(tzinfo=_tz.utc)
        if reserva is not None and reserva < limite:
            limite = reserva
        if limite <= __import__('datetime').datetime.now(__import__('datetime').timezone.utc):
            raise HTTPException(409, 'El plazo de tu reserva venció. Los lugares se liberan al cierre del día previo al inicio y, el mismo día, solo hasta 3 horas antes de la primera sesión.')
        automatico = bool(taller["confirmacion_automatica"])
        # Con el interruptor activo la inscripción se confirma aquí mismo; el
        # comprobante se queda en revisión para que la profesional pueda corregirla.
        recibido = conn.execute(
            "UPDATE public.taller_inscripcion SET comprobante_estado = 'revision', comprobante_nombre = %s, "
            "comprobante_mime = %s, comprobante_archivo = %s, comprobante_en = statement_timestamp(), "
            "comprobante_motivo = NULL, comprobante_version = comprobante_version + 1, "
            "estado = CASE WHEN %s THEN 'Aceptada' ELSE estado END "
            "WHERE id_inscripcion = %s AND reserva_pago_hasta > statement_timestamp() "
            "RETURNING comprobante_en",
            (nombre, mime, contenido, automatico, pago["id_inscripcion"]),
        ).fetchone()
        if not recibido:
            raise HTTPException(409, "El plazo de tu reserva venció. Solicita acceso de nuevo si hay lugares.")
    # Fuera de la transacción con FOR UPDATE: el dossier lee este mismo taller.
    if automatico:
        _regenerar_dossier(id_taller)
    return {"solicitud": "Aceptada" if automatico else "Pago en revisión",
            "comprobante_nombre": nombre, "comprobante_estado": "revision", **recibido}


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
        # La inscripción aceptada automáticamente también queda pendiente de
        # revisión: se distingue por comprobante_estado, no por el estado del alta.
        if pago["comprobante_estado"] != "revision" or pago["comprobante_version"] != decision.version:
            raise HTTPException(409, "El comprobante cambió o ya fue revisado. Actualiza la lista de pagos.")
        if decision.accion == "confirmar":
            conn.execute(
                "UPDATE public.taller_inscripcion SET estado = 'Aceptada', comprobante_estado = 'confirmado' "
                "WHERE id_inscripcion = %s", (pago["id_inscripcion"],),
            )
            respuesta = {"solicitud": "Aceptada"}
        elif taller["confirmacion_automatica"]:
            # Vuelve a pendiente para que la paciente pueda resubir y se confirme sola.
            conn.execute(
                "UPDATE public.taller_inscripcion SET estado = 'Pendiente', comprobante_estado = 'reemplazo', "
                "comprobante_motivo = %s, reserva_pago_hasta = statement_timestamp() + %s * interval '1 hour' "
                "WHERE id_inscripcion = %s",
                (motivo, HORAS_RESERVA_PAGO, pago["id_inscripcion"]),
            )
            respuesta = {"solicitud": "Requiere otro comprobante"}
        else:
            resultado = conn.execute(
                "UPDATE public.taller_inscripcion SET comprobante_estado = 'reemplazo', comprobante_motivo = %s, "
                "reserva_pago_hasta = CASE WHEN pago_desde IS NOT NULL THEN reserva_pago_hasta ELSE statement_timestamp() + %s * interval '1 hour' END WHERE id_inscripcion = %s "
                "RETURNING reserva_pago_hasta > statement_timestamp() AS vigente",
                (motivo, HORAS_RESERVA_PAGO, pago["id_inscripcion"]),
            ).fetchone()
            respuesta = {"solicitud": "Requiere otro comprobante" if resultado["vigente"] else "Reserva vencida"}
    _regenerar_dossier(id_taller)
    return respuesta
