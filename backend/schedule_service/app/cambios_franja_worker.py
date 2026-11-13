"""Aplica cambios consensuados y libera solicitudes de cambios descartados."""
from datetime import datetime, timezone

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.franjas import bloquear_agenda
from app.retiros_meet import encolar_retiro, operacion_verificada

MAX_CAMBIOS = 20


async def marcar_revision(db, id_cambio, motivo, ahora):
    await db.execute(text("""
        UPDATE public.cambio_franja SET estado='revision',motivo_revision=:motivo,revisada_en=:ahora
        WHERE id_cambio=:id AND estado='pendiente'
    """), {"id": id_cambio, "motivo": motivo, "ahora": ahora})


async def evaluar_cambio(db, id_cambio, especialista, ahora):
    """Verifica el consenso y aplica sin sobrescribir cambios ajenos."""
    await bloquear_agenda(db, especialista)
    await db.execute(text("SELECT pg_advisory_xact_lock(73643,:id)"), {"id": especialista})
    cambio = (await db.execute(text("""
        SELECT * FROM public.cambio_franja WHERE id_cambio=:id AND estado='pendiente' FOR UPDATE SKIP LOCKED
    """), {"id": id_cambio})).mappings().one_or_none()
    if cambio is None:
        return "omitido"
    afectadas = (await db.execute(text("""
        SELECT a.id_cita,a.id_reagenda,r.estado AS estado_reagenda,
               original.estado AS estado_original,original.id_paciente AS paciente_original,
               original.id_especialista AS especialista_original,
               nueva.estado AS estado_nueva,nueva.id_paciente AS paciente_nueva,
               nueva.id_especialista AS especialista_nueva
        FROM public.cambio_franja_cita a JOIN public.cita original ON original.id_cita=a.id_cita
        LEFT JOIN public.reagenda_cita r ON r.id_reagenda=a.id_reagenda
        LEFT JOIN public.cita nueva ON nueva.id_cita=r.id_cita_propuesta
        WHERE a.id_cambio=:id ORDER BY a.id_cita
    """), {"id": id_cambio})).mappings().all()
    if not afectadas:
        await marcar_revision(db, id_cambio, "sin_citas_afectadas", ahora)
        return "revision"
    if any((a["id_reagenda"] is None and a["estado_original"] != "confirmada")
           or a["estado_reagenda"] in ("rechazada", "vencida", "cancelada", "fallida")
           or (a["estado_reagenda"] == "aceptada" and a["estado_nueva"] == "cancelada")
           for a in afectadas):
        await db.execute(text("""
            UPDATE public.cambio_franja SET estado='descartado',limpieza_pendiente=true,revisada_en=:ahora
            WHERE id_cambio=:id
        """), {"id": id_cambio, "ahora": ahora})
        return "descartado"
    if any(a["id_reagenda"] is None or a["estado_reagenda"] != "aceptada" for a in afectadas):
        await db.execute(text("UPDATE public.cambio_franja SET revisada_en=:ahora WHERE id_cambio=:id"),
                         {"id": id_cambio, "ahora": ahora})
        return "pendiente"
    if any(a["estado_original"] != "cancelada" or a["estado_nueva"] != "confirmada"
           or a["paciente_original"] != a["paciente_nueva"]
           or a["especialista_original"] != a["especialista_nueva"]
           or a["especialista_original"] != especialista for a in afectadas):
        await marcar_revision(db, id_cambio, "citas_inconsistentes", ahora)
        return "revision"
    franja = (await db.execute(text("""
        SELECT id_especialista,fecha,zona_horaria,hora_inicio,hora_fin,inicio_utc,fin_utc,duracion_minutos
        FROM public.franja_disponibilidad WHERE id_franja=:id FOR UPDATE
    """), {"id": cambio["id_franja"]})).mappings().one_or_none()
    if (franja is None or franja["id_especialista"] != especialista or franja["fecha"] != cambio["fecha"]
            or franja["zona_horaria"] != cambio["zona_horaria"]
            or franja["hora_inicio"] != cambio["anterior_hora_inicio"]
            or franja["hora_fin"] != cambio["anterior_hora_fin"]
            or franja["inicio_utc"] != cambio["anterior_inicio"] or franja["fin_utc"] != cambio["anterior_fin"]
            or franja["duracion_minutos"] != cambio["anterior_duracion"]):
        await marcar_revision(db, id_cambio, "franja_modificada", ahora)
        return "revision"
    conflicto = (await db.execute(text("""
        SELECT EXISTS (SELECT 1 FROM public.cita c
            WHERE c.id_especialista=:especialista AND c.estado<>'cancelada'
              AND (c.id_franja=:franja OR (c.fecha_inicio < :anterior_fin AND c.fecha_fin > :anterior_inicio))
              AND NOT (c.fecha_inicio >= :inicio AND c.fecha_fin <= :fin
                  AND c.fecha_fin=c.fecha_inicio + :duracion * interval '1 minute'
                  AND mod(EXTRACT(EPOCH FROM (c.fecha_inicio - :inicio)),
                          CAST(:duracion AS numeric) * CAST(60 AS numeric))=0))
          OR EXISTS (SELECT 1 FROM public.franja_disponibilidad f
            WHERE f.id_especialista=:especialista AND f.id_franja<>:franja
              AND f.inicio_utc < :fin AND f.fin_utc > :inicio)
          OR EXISTS (SELECT 1 FROM public.contrapropuesta_cita p JOIN public.cita c ON c.id_cita=p.id_cita_propuesta
            WHERE p.tipo='manual' AND c.id_especialista=:especialista AND c.estado<>'cancelada'
              AND c.fecha_inicio < :fin AND c.fecha_fin > :inicio)
          OR EXISTS (SELECT 1 FROM public.disponibilidad d
            WHERE d.id_especialista=:especialista AND :fecha BETWEEN d.fecha_inicio AND d.fecha_fin
              AND d.dia_semana=EXTRACT(ISODOW FROM CAST(:fecha AS date)))
          OR EXISTS (SELECT 1 FROM public.excepcion_disponibilidad e
            WHERE e.id_especialista=:especialista AND e.fecha=:fecha)
    """), {"especialista": especialista, "franja": cambio["id_franja"], "fecha": cambio["fecha"],
            "anterior_inicio": cambio["anterior_inicio"], "anterior_fin": cambio["anterior_fin"],
            "inicio": cambio["inicio_utc"], "fin": cambio["fin_utc"],
            "duracion": cambio["duracion_minutos"]})).scalar_one()
    if conflicto:
        await marcar_revision(db, id_cambio, "conflicto_actual", ahora)
        return "revision"
    try:
        async with db.begin_nested():
            await db.execute(text("""
                UPDATE public.franja_disponibilidad SET hora_inicio=:hora_inicio,hora_fin=:hora_fin,
                    inicio_utc=:inicio,fin_utc=:fin,duracion_minutos=:duracion WHERE id_franja=:id
            """), {"id": cambio["id_franja"], "hora_inicio": cambio["hora_inicio"],
                    "hora_fin": cambio["hora_fin"], "inicio": cambio["inicio_utc"],
                    "fin": cambio["fin_utc"], "duracion": cambio["duracion_minutos"]})
    except IntegrityError as error:
        if getattr(error.orig, "sqlstate", None) != "23P01":
            raise
        await marcar_revision(db, id_cambio, "franja_solapada", ahora)
        return "revision"
    await db.execute(text("""
        UPDATE public.cambio_franja SET estado='aplicado',revisada_en=:ahora WHERE id_cambio=:id
    """), {"id": id_cambio, "ahora": ahora})
    return "aplicado"


async def limpiar_reagenda(db, id_cambio, id_reagenda, ahora):
    """Cancela solo solicitudes aún no completadas; conserva reagendas aceptadas."""
    previo = (await db.execute(text("""
        SELECT r.id_cita_original,r.id_cita_propuesta FROM public.reagenda_cita r
        JOIN public.cambio_franja_cita a ON a.id_reagenda=r.id_reagenda
        WHERE r.id_reagenda=:reagenda AND a.id_cambio=:cambio
    """), {"reagenda": id_reagenda, "cambio": id_cambio})).mappings().one_or_none()
    if previo is None:
        return False
    filas = (await db.execute(text("""
        SELECT id_cita,id_paciente,id_especialista,estado,modalidad,fecha_inicio,fecha_fin,
               operacion_meet,evento_meet
        FROM public.cita WHERE id_cita IN (:original,:propuesta) ORDER BY id_cita FOR UPDATE
    """), {"original": previo["id_cita_original"], "propuesta": previo["id_cita_propuesta"]})).mappings().all()
    citas = {fila["id_cita"]: fila for fila in filas}
    original, propuesta = citas.get(previo["id_cita_original"]), citas.get(previo["id_cita_propuesta"])
    reagenda = (await db.execute(text("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=:id FOR UPDATE"),
                                 {"id": id_reagenda})).mappings().one_or_none()
    cambio = (await db.execute(text("SELECT estado FROM public.cambio_franja WHERE id_cambio=:id FOR UPDATE"),
                               {"id": id_cambio})).mappings().one_or_none()
    if cambio is None or cambio["estado"] != "descartado" or reagenda is None:
        return False
    if reagenda["estado"] not in ("pendiente", "preparando"):
        return True
    if (original is None or propuesta is None or original["id_paciente"] != propuesta["id_paciente"]
            or original["id_especialista"] != propuesta["id_especialista"]):
        return False
    if propuesta["estado"] == "preparando" and propuesta["modalidad"] == "virtual":
        try:
            operacion = operacion_verificada(propuesta["operacion_meet"], propuesta["evento_meet"])
        except ValueError:
            return False
        await encolar_retiro(db, propuesta["id_cita"], operacion,
                             propuesta["fecha_inicio"], propuesta["fecha_fin"], ahora)
    elif propuesta["estado"] not in ("pendiente", "cancelada"):
        return False
    if propuesta["estado"] != "cancelada":
        await db.execute(text("""
            UPDATE public.cita SET estado='cancelada',solicitud_vence=NULL,
                preparando_desde=NULL,meet_lease_hasta=NULL WHERE id_cita=:id
        """), {"id": propuesta["id_cita"]})
    await db.execute(text("UPDATE public.reagenda_cita SET estado='cancelada' WHERE id_reagenda=:id"),
                     {"id": id_reagenda})
    return True


async def ejecutar_pasada(sesiones, *, ahora=None, limite=MAX_CAMBIOS):
    if not 1 <= limite <= MAX_CAMBIOS:
        raise ValueError("El lote debe contener entre 1 y 20 cambios.")
    ahora = ahora or datetime.now(timezone.utc)
    if ahora.utcoffset() is None:
        raise ValueError("Se requiere un instante con zona horaria.")
    async with sesiones() as db:
        filas = (await db.execute(text("""
            SELECT id_cambio,id_especialista,estado FROM public.cambio_franja
            WHERE estado='pendiente' OR (estado='descartado' AND limpieza_pendiente=true)
            ORDER BY COALESCE(revisada_en,creada_en),id_cambio LIMIT :limite
        """), {"limite": limite})).mappings().all()
    resumen = {"aplicados": 0, "descartados": 0, "revision": 0, "pendientes": 0, "limpiezas": 0}
    for fila in filas:
        if fila["estado"] == "pendiente":
            async with sesiones() as db:
                try:
                    estado = await evaluar_cambio(db, fila["id_cambio"], fila["id_especialista"], ahora)
                    await db.commit()
                except Exception:
                    await db.rollback()
                    raise
            clave = {"aplicado": "aplicados", "descartado": "descartados", "revision": "revision",
                     "pendiente": "pendientes", "omitido": None}[estado]
            if clave:
                resumen[clave] += 1
        else:
            async with sesiones() as db:
                vinculadas = (await db.execute(text("""
                    SELECT r.id_reagenda FROM public.cambio_franja_cita a
                    JOIN public.reagenda_cita r ON r.id_reagenda=a.id_reagenda
                    WHERE a.id_cambio=:id AND r.estado IN ('pendiente','preparando') ORDER BY r.id_reagenda
                """), {"id": fila["id_cambio"]})).scalars().all()
            for id_reagenda in vinculadas:
                async with sesiones() as db:
                    try:
                        await limpiar_reagenda(db, fila["id_cambio"], id_reagenda, ahora)
                        await db.commit()
                    except Exception:
                        await db.rollback()
                        raise
            async with sesiones() as db:
                await db.execute(text("""
                    UPDATE public.cambio_franja SET limpieza_pendiente=false,revisada_en=:ahora
                    WHERE id_cambio=:id AND estado='descartado' AND NOT EXISTS (
                        SELECT 1 FROM public.cambio_franja_cita a
                        JOIN public.reagenda_cita r ON r.id_reagenda=a.id_reagenda
                        WHERE a.id_cambio=:id AND r.estado IN ('pendiente','preparando'))
                """), {"id": fila["id_cambio"], "ahora": ahora})
                await db.commit()
            resumen["limpiezas"] += 1
    return resumen
