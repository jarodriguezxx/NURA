"""Cola persistente de preparación de Meet.

El alquiler (lease) se confirma antes de llamar a Google para no mantener
transacciones abiertas durante la red. Nunca se confirma una cita sin enlace
válido; las operaciones inciertas conservan su UUID/evento para recuperación.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from app.cambios_franja_estado import descartar_por_reagendas
from app.meet_lock import bloquear_evento, llamar_en_hilo
from app.retiros_meet import encolar_retiro, operacion_verificada

PREPARACION_MAXIMA = timedelta(minutes=10)
LEASE = timedelta(seconds=45)
MAX_LOTE = 5


@dataclass(frozen=True)
class Preparacion:
    id_cita: int
    operacion_meet: object
    inicio: datetime
    fin: datetime
    intentos: int
    evento_meet: str | None


def _preparaciones(filas):
    return [Preparacion(fila["id_cita"], fila["operacion_meet"], fila["fecha_inicio"],
                        fila["fecha_fin"], fila["intentos_meet"], fila["evento_meet"])
            for fila in filas]


async def reclamar(db, ahora, *, vencidas, limite=MAX_LOTE):
    """Toma un lote con SKIP LOCKED y devuelve el lease al confirmar fuera de aquí."""
    corte = ahora - PREPARACION_MAXIMA
    filtro = "preparando_desde <= :corte" if vencidas else "preparando_desde > :corte"
    filas = (await db.execute(text(f"""
        UPDATE public.cita SET meet_lease_hasta = :hasta
        WHERE id_cita IN (
            SELECT id_cita FROM public.cita
            WHERE estado = 'preparando'
              AND {filtro}
              AND preparando_desde <= :ahora
              AND (meet_lease_hasta IS NULL OR meet_lease_hasta <= :ahora)
            ORDER BY preparando_desde, id_cita
            LIMIT :lote
            FOR UPDATE SKIP LOCKED
        )
        RETURNING id_cita, operacion_meet, fecha_inicio, fecha_fin,
                  intentos_meet, evento_meet
    """), {"ahora": ahora, "corte": corte,
            "hasta": ahora + LEASE, "lote": limite})).mappings().all()
    return _preparaciones(filas)


async def confirmar(db, preparacion, enlace, evento_id, *, ahora=None):
    relacion = (await db.execute(text("""
        SELECT id_reagenda,id_cita_original,estado FROM public.reagenda_cita
        WHERE id_cita_propuesta=:cita
    """), {"cita": preparacion.id_cita})).mappings().one_or_none()
    if relacion is not None:
        if relacion["estado"] != "preparando":
            return False
        filas = (await db.execute(text("""
            SELECT id_cita,id_paciente,id_especialista,estado,modalidad,fecha_inicio,fecha_fin,
                   operacion_meet,evento_meet,enlace_virtual
            FROM public.cita WHERE id_cita IN (:original,:propuesta) ORDER BY id_cita FOR UPDATE
        """), {"original": relacion["id_cita_original"], "propuesta": preparacion.id_cita})).mappings().all()
        por_id = {fila["id_cita"]: fila for fila in filas}
        original, propuesta = por_id.get(relacion["id_cita_original"]), por_id.get(preparacion.id_cita)
        estado = (await db.execute(text("""
            SELECT estado FROM public.reagenda_cita WHERE id_reagenda=:id FOR UPDATE
        """), {"id": relacion["id_reagenda"]})).scalar_one_or_none()
        momento = ahora or datetime.now(timezone.utc)
        if estado != "preparando":
            return False
        grupo = (await db.execute(text("""
            SELECT cf.estado FROM public.cambio_franja_cita a
            JOIN public.cambio_franja cf ON cf.id_cambio=a.id_cambio
            WHERE a.id_reagenda=:id FOR UPDATE OF cf
        """), {"id": relacion["id_reagenda"]})).mappings().one_or_none()
        valida = (original is not None and propuesta is not None
                  and original["estado"] == "confirmada" and original["modalidad"] == "virtual"
                  and propuesta["estado"] == "preparando" and propuesta["modalidad"] == "virtual"
                  and propuesta["operacion_meet"] == preparacion.operacion_meet
                  and original["id_paciente"] == propuesta["id_paciente"]
                  and original["id_especialista"] == propuesta["id_especialista"]
                  and momento < original["fecha_inicio"] and momento < propuesta["fecha_inicio"]
                  and original["enlace_virtual"] is not None
                  and (grupo is None or grupo["estado"] == "pendiente"))
        try:
            operacion_original = operacion_verificada(original["operacion_meet"], original["evento_meet"]) if valida else None
        except ValueError:
            valida = False
            operacion_original = None
        if not valida:
            liberada = await liberar(db, preparacion, evento_id, ahora=momento)
            return None if liberada else False
        await encolar_retiro(db, relacion["id_cita_original"], operacion_original,
                             original["fecha_inicio"], original["fecha_fin"], momento)
        cancelada = await db.execute(text("""
            UPDATE public.cita SET estado='cancelada' WHERE id_cita=:id AND estado='confirmada' RETURNING id_cita
        """), {"id": relacion["id_cita_original"]})
        if cancelada.scalar_one_or_none() is None:
            raise SQLAlchemyError("No se pudo completar la transición de la cita original.")
        nueva = await db.execute(text("""
            UPDATE public.cita SET estado='confirmada',enlace_virtual=:enlace,evento_meet=:evento,
                preparando_desde=NULL,meet_lease_hasta=NULL,intentos_meet=intentos_meet+1
            WHERE id_cita=:cita AND estado='preparando' AND operacion_meet=:operacion
            RETURNING id_cita
        """), {"enlace": enlace, "evento": evento_id, "cita": preparacion.id_cita,
                "operacion": preparacion.operacion_meet})
        if nueva.scalar_one_or_none() is None:
            raise SQLAlchemyError("No se pudo completar la transición de la cita nueva.")
        finalizada = await db.execute(text("""
            UPDATE public.reagenda_cita SET estado='aceptada'
            WHERE id_reagenda=:id AND estado='preparando' RETURNING id_reagenda
        """), {"id": relacion["id_reagenda"]})
        if finalizada.scalar_one_or_none() is None:
            raise SQLAlchemyError("No se pudo completar la reagenda.")
        return True
    resultado = await db.execute(text("""
        UPDATE public.cita
        SET estado = 'confirmada', enlace_virtual = :enlace, evento_meet = :evento,
            preparando_desde = NULL, meet_lease_hasta = NULL,
            intentos_meet = intentos_meet + 1
        WHERE id_cita = :cita AND estado = 'preparando' AND operacion_meet = :operacion
        RETURNING id_cita
    """), {"enlace": enlace, "evento": evento_id, "cita": preparacion.id_cita,
            "operacion": preparacion.operacion_meet})
    return resultado.scalar_one_or_none() is not None


async def liberar(db, preparacion, evento_id=None, *, ahora=None):
    """Cancela y encola el retiro en la misma transacción si se libera la cita."""
    resultado = await db.execute(text("""
        UPDATE public.cita
        SET estado = 'cancelada', meet_preparacion_fallida = true,
            evento_meet = COALESCE(:evento, evento_meet),
            preparando_desde = NULL, meet_lease_hasta = NULL,
            intentos_meet = intentos_meet + 1
        WHERE id_cita = :cita AND estado = 'preparando' AND operacion_meet = :operacion
        RETURNING id_cita
    """), {"evento": evento_id, "cita": preparacion.id_cita,
            "operacion": preparacion.operacion_meet})
    if resultado.scalar_one_or_none() is None:
        return False
    await db.execute(text("""
        INSERT INTO public.retiro_evento_meet
            (id_cita,operacion_meet,fecha_inicio,fecha_fin,requiere_verificacion,proximo_intento)
        VALUES (:cita,:operacion,:inicio,:fin,true,:ahora)
    """), {"cita": preparacion.id_cita, "operacion": preparacion.operacion_meet,
            "inicio": preparacion.inicio, "fin": preparacion.fin,
            "ahora": ahora or datetime.now(timezone.utc)})
    reagenda = await db.execute(text("""
        UPDATE public.reagenda_cita SET estado='fallida'
        WHERE id_cita_propuesta=:cita AND estado='preparando'
        RETURNING id_reagenda
    """), {"cita": preparacion.id_cita})
    await descartar_por_reagendas(db, list(reagenda.scalars().all()))
    return True


async def reintentar(db, preparacion):
    resultado = await db.execute(text("""
        UPDATE public.cita
        SET intentos_meet = intentos_meet + 1, meet_lease_hasta = NULL
        WHERE id_cita = :cita AND estado = 'preparando' AND operacion_meet = :operacion
        RETURNING id_cita
    """), {"cita": preparacion.id_cita, "operacion": preparacion.operacion_meet})
    return resultado.scalar_one_or_none() is not None


async def ejecutar_pasada(sesiones, cliente, *, ahora=None, limite=MAX_LOTE, guardia=bloquear_evento):
    """Una pasada: reclamar → cerrar → red → transacción corta de resultado."""
    reloj = (lambda: ahora) if ahora is not None else (lambda: datetime.now(timezone.utc))
    corte_actual = reloj()
    resumen = {"revisadas": 0, "confirmadas": 0, "canceladas": 0, "reintentos": 0}
    async with sesiones() as db:
        pendientes = await reclamar(db, corte_actual, vencidas=False, limite=limite)
        vencidas = await reclamar(db, corte_actual, vencidas=True, limite=limite)
        await db.commit()
    resumen["revisadas"] = len(pendientes) + len(vencidas)

    for preparacion, vencida in [(p, True) for p in vencidas] + [(p, False) for p in pendientes]:
        # La exclusión comparte una conexión dedicada con el retiro; ninguna
        # transacción permanece abierta durante la llamada externa.
        async with guardia(sesiones, preparacion.id_cita):
            async with sesiones() as db:
                vigente = (await db.execute(text("""
                    SELECT EXISTS (SELECT 1 FROM public.cita WHERE id_cita=:cita
                                   AND estado='preparando' AND operacion_meet=:operacion)
                """), {"cita": preparacion.id_cita,
                        "operacion": preparacion.operacion_meet})).scalar_one()
                await db.commit()
            if not vigente:
                continue
            resultado = None
            try:
                metodo = cliente.consultar if vencida else cliente.crear
                resultado = await llamar_en_hilo(metodo, preparacion.operacion_meet,
                                                preparacion.inicio, preparacion.fin)
            except Exception:
                resultado = None
            async with sesiones() as db:
                if resultado is not None and resultado.estado == "lista":
                    confirmada = await confirmar(db, preparacion, resultado.enlace, resultado.evento_id, ahora=reloj())
                    if confirmada is True:
                        resumen["confirmadas"] += 1
                    elif confirmada is None:
                        resumen["canceladas"] += 1
                elif vencida or (resultado is not None and resultado.estado == "fallida"):
                    if await liberar(db, preparacion, resultado.evento_id if resultado is not None else None,
                                     ahora=reloj()):
                        resumen["canceladas"] += 1
                elif await reintentar(db, preparacion):
                    resumen["reintentos"] += 1
                await db.commit()
    return resumen
