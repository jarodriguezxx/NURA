"""Cola persistente de retiros coordinada con la creación de Meet.

Un 404 o incluso un DELETE no prueban que una creación incierta no llegue
después: esos trabajos permanecen pendientes de verificación explícita.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from sqlalchemy import text
from app.meet_lock import bloquear_evento, llamar_en_hilo

MAX_LOTE = 5
LEASE = timedelta(seconds=45)
REINTENTO = timedelta(minutes=1)


def operacion_verificada(operacion, evento):
    try:
        identificador = UUID(str(operacion))
    except (ValueError, TypeError, AttributeError):
        raise ValueError("Operación Meet inválida.") from None
    if evento and evento != "nura" + identificador.hex:
        raise ValueError("El evento Meet no corresponde a la operación.")
    return identificador


async def encolar_retiro(db, id_cita, operacion, inicio, fin, ahora):
    """Se ejecuta dentro de la transacción que cancela la cita."""
    await db.execute(text("""
        INSERT INTO public.retiro_evento_meet
            (id_cita,operacion_meet,fecha_inicio,fecha_fin,requiere_verificacion,proximo_intento)
        VALUES (:cita,:operacion,:inicio,:fin,true,:ahora)
    """), {"cita": id_cita, "operacion": operacion, "inicio": inicio, "fin": fin, "ahora": ahora})


@dataclass(frozen=True)
class Retiro:
    id_retiro: int
    id_cita: int
    intentos: int
    operacion_meet: object
    fecha_inicio: datetime
    fecha_fin: datetime
    lease_token: object


async def reclamar(db, ahora, *, limite=MAX_LOTE):
    if ahora.utcoffset() is None or not 1 <= limite <= MAX_LOTE:
        raise ValueError("Se requiere un instante con zona y un lote entre 1 y 5.")
    token = uuid4()
    filas = (await db.execute(text("""
        UPDATE public.retiro_evento_meet SET lease_token=:token, lease_hasta=:hasta,
            intentos=intentos + 1
        WHERE id_retiro IN (
            SELECT id_retiro FROM public.retiro_evento_meet
            WHERE estado='pendiente' AND proximo_intento <= :ahora
              AND (lease_hasta IS NULL OR lease_hasta <= :ahora)
            ORDER BY proximo_intento,id_retiro LIMIT :limite FOR UPDATE SKIP LOCKED
        )
        RETURNING id_retiro,id_cita,intentos,operacion_meet,fecha_inicio,fecha_fin,lease_token
    """), {"token": token, "hasta": ahora + LEASE, "ahora": ahora,
            "limite": limite})).mappings().all()
    return [Retiro(**dict(fila)) for fila in filas]


async def finalizar(db, retiro, salida, ahora):
    if salida not in ("retirado", "ausente", "error") or ahora.utcoffset() is None:
        raise ValueError("Resultado o instante de retiro inválido.")
    demora = min(timedelta(hours=1), REINTENTO * (2 ** min(max(retiro.intentos - 1, 0), 6)))
    result = await db.execute(text("""
        UPDATE public.retiro_evento_meet
        SET estado = CASE WHEN :salida IN ('retirado','ausente') AND NOT requiere_verificacion
                          THEN 'retirado' ELSE 'pendiente' END,
            ultima_salida = :salida, lease_token = NULL, lease_hasta = NULL,
            proximo_intento = :proximo
        WHERE id_retiro = :id AND estado = 'pendiente' AND lease_token = :token
        RETURNING estado
    """), {"id": retiro.id_retiro, "token": retiro.lease_token,
            "salida": salida, "proximo": ahora + demora})
    return result.scalar_one_or_none()


async def ejecutar_pasada(sesiones, cliente, *, ahora=None, limite=MAX_LOTE, guardia=bloquear_evento):
    """Reclamar y confirmar, llamar a Google sin transacción, registrar resultado."""
    ahora = ahora or datetime.now(timezone.utc)
    async with sesiones() as db:
        try:
            retiros = await reclamar(db, ahora, limite=limite)
            await db.commit()
        except Exception:
            await db.rollback()
            raise
    resumen = {"revisados": len(retiros), "retirados": 0, "pendientes": 0, "lease_perdido": 0}
    for retiro in retiros:
        async with guardia(sesiones, retiro.id_cita):
            async with sesiones() as db:
                vigente = (await db.execute(text("""
                    SELECT EXISTS (SELECT 1 FROM public.retiro_evento_meet
                                   WHERE id_retiro=:id AND estado='pendiente' AND lease_token=:token)
                """), {"id": retiro.id_retiro, "token": retiro.lease_token})).scalar_one()
                await db.commit()
            if not vigente:
                resumen["lease_perdido"] += 1
                continue
            try:
                salida = await llamar_en_hilo(cliente.eliminar_cita, retiro.operacion_meet,
                                              retiro.fecha_inicio, retiro.fecha_fin)
                if salida not in ("retirado", "ausente"):
                    salida = "error"
            except Exception:
                salida = "error"
            async with sesiones() as db:
                try:
                    estado = await finalizar(db, retiro, salida, ahora)
                    await db.commit()
                except Exception:
                    await db.rollback()
                    raise
            clave = {"retirado": "retirados", "pendiente": "pendientes", None: "lease_perdido"}[estado]
            resumen[clave] += 1
    return resumen
