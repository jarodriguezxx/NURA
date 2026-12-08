"""Reserva, consulta y cancelación parcial de citas propias."""
import os
from datetime import timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.cambios_franja_estado import descartar_por_reagendas
from app.database import get_auth_db, get_db, get_patients_db
from app.horarios import instante_actual
from app.plazos_citas import VIGENCIA_PAGO, puede_cancelar, puede_solicitar_cita, vencimiento_solicitud
from app.meet_queue import PREPARACION_MAXIMA
from app.retiros_meet import encolar_retiro, operacion_verificada
from app.schemas.cita import CitaCreate, CitaAceptacion
from app.security import (
    AgendaIdentity, Patient, Specialist, agenda_identity, patient_identity, specialist_identity,
)
from app.zonas import validar_zona_iana

router = APIRouter(prefix="/api/agenda", tags=["Citas"])

CAMPOS_CITA = """
    id_cita, id_paciente, id_especialista, id_franja, modalidad, estado,
    ubicacion, direccion, fecha_inicio, fecha_fin, solicitud_vence,
    precio_centavos, estado_pago, pago_vence, comprobante_nombre,
    comprobante_mime, comprobante_en, comprobante_version, comprobante_motivo,
    (enlace_virtual IS NOT NULL) AS tiene_enlace
"""


def presentar(fila, zona, cuenta_paciente=None, *, profesional=False):
    """Nunca publica el enlace virtual: solo si la conferencia está lista."""
    inicio, fin = fila["fecha_inicio"], fila["fecha_fin"]
    data = {
        "id_cita": fila["id_cita"],
        "id_paciente": fila["id_paciente"],
        "id_especialista": fila["id_especialista"],
        "id_franja": fila["id_franja"],
        "modalidad": fila["modalidad"],
        "estado": fila["estado"],
        "ubicacion": fila["ubicacion"],
        "direccion": fila["direccion"],
        "inicio_utc": inicio,
        "fin_utc": fin,
        "inicio_local": inicio.astimezone(zona),
        "fin_local": fin.astimezone(zona),
        "zona_horaria": str(zona),
        "solicitud_vence": fila.get("solicitud_vence"),
        "precio_centavos": fila.get("precio_centavos", 0),
        "estado_pago": fila.get("estado_pago", "no_requerido"),
        "pago_vence": fila.get("pago_vence"),
        "comprobante_nombre": fila.get("comprobante_nombre"),
        "comprobante_mime": fila.get("comprobante_mime"),
        "comprobante_en": fila.get("comprobante_en"),
        "comprobante_version": fila.get("comprobante_version", 0),
        "comprobante_motivo": fila.get("comprobante_motivo"),
        "conferencia_lista": bool(fila["modalidad"] == "virtual"
                                  and fila["estado"] == "confirmada" and fila["tiene_enlace"]),
    }
    if profesional:
        data["nombre_paciente"] = cuenta_paciente["nombre"] if cuenta_paciente else None
        data["id_usuario_paciente"] = cuenta_paciente["id_usuario"] if cuenta_paciente else None
        data["meet_preparacion_fallida"] = bool(fila.get("meet_preparacion_fallida"))
        data["meet_preparacion_demora"] = bool(fila.get("meet_preparacion_demora"))
    return data


async def cuentas_de_pacientes(filas, patients_db, auth_db):
    """Solo después de filtrar por especialista; bases distintas, sin suponer IDs iguales."""
    ids = sorted({fila["id_paciente"] for fila in filas})
    if not ids:
        return {}
    try:
        vinculos = (await patients_db.execute(text("""
            SELECT id_paciente, id_usuario FROM public.paciente
            WHERE id_paciente = ANY(CAST(:ids AS integer[]))
        """), {"ids": ids})).mappings().all()
        usuarios = sorted({row["id_usuario"] for row in vinculos})
        if not usuarios:
            return {}
        nombres = (await auth_db.execute(text("""
            SELECT id_usuario, nombre FROM public.usuario
            WHERE id_usuario = ANY(CAST(:ids AS integer[])) AND lower(trim(tipo)) = 'paciente'
        """), {"ids": usuarios})).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el nombre de los pacientes.") from None
    por_usuario = {row["id_usuario"]: row for row in nombres}
    return {row["id_paciente"]: por_usuario.get(row["id_usuario"]) for row in vinculos}


def zona_solicitada(valor: str):
    try:
        return validar_zona_iana(valor)
    except ValueError:
        raise HTTPException(422, "Indica una zona horaria IANA válida.") from None


def reloj_cancelacion():
    """Permite consultar el reloj después de obtener el bloqueo de la cita."""
    return instante_actual


def reloj_aceptacion():
    """Permite comprobar los plazos tras adquirir el bloqueo de la solicitud."""
    return instante_actual


def reloj_solicitud():
    """Reloj consultado de nuevo tras esperar los bloqueos de la reserva."""
    return instante_actual


@router.post("/citas", status_code=201)
async def crear_cita(
    datos: CitaCreate,
    identity: Patient = Depends(patient_identity),
    auth_db: AsyncSession = Depends(get_auth_db),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_solicitud),
):
    """Reserva un bloque publicado; la exclusión de PostgreSQL decide las carreras."""
    if os.getenv('PACIENTES_POR_NUTRIOLOGA', '0') == '1':
        try:
            allowed = await auth_db.execute(text('SELECT 1 FROM public.paciente_nutriologa a JOIN public.especialistas e ON e.id_usuario=a.id_nutriologa_usuario WHERE a.id_paciente_usuario=:patient AND e.id_especialista=:specialist AND e.estado'), {'patient': identity.user_id, 'specialist': datos.id_especialista})
            if allowed.scalar_one_or_none() is None:
                raise HTTPException(403, 'Solo puedes solicitar citas con tu nutrióloga asignada.')
        except SQLAlchemyError:
            raise HTTPException(503, 'No se pudo verificar la asignación de la paciente.') from None
    zona = zona_solicitada(datos.zona_horaria)
    inicio = datos.inicio_utc
    if not puede_solicitar_cita(inicio, reloj()):
        raise HTTPException(409, "La cita requiere al menos dos horas de anticipación.")

    try:
        specialist = await auth_db.execute(text("""
            SELECT e.id_especialista
            FROM public.especialistas e JOIN public.usuario u ON u.id_usuario = e.id_usuario
            WHERE e.id_especialista = :id AND e.estado = true
              AND lower(trim(u.tipo)) IN ('nutrióloga', 'psicóloga')
        """), {"id": datos.id_especialista})
        if specialist.scalar_one_or_none() is None:
            raise HTTPException(404, "Especialista no disponible.")
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo verificar a la especialista.") from None

    try:
        # Serializa escritores de la API; la restricción de exclusión sigue siendo
        # la garantía frente a SQL directo y solicitudes simultáneas.
        await db.execute(text("SELECT pg_advisory_xact_lock(73643, :id)"),
                         {"id": datos.id_especialista})
        await db.execute(text("SELECT pg_advisory_xact_lock(73644, :id)"),
                         {"id": identity.patient_id})
        ahora = reloj()
        if not puede_solicitar_cita(inicio, ahora):
            raise HTTPException(409, "La cita requiere al menos dos horas de anticipación.")
        franja = (await db.execute(text("""
            SELECT f.id_franja, f.duracion_minutos, consultorio.ubicacion, consultorio.direccion
            FROM public.franja_disponibilidad f
            LEFT JOIN public.consultorio_especialista consultorio
                ON consultorio.id_especialista = f.id_especialista
            WHERE f.id_especialista = :especialista
              AND f.reservable = true
              AND NOT EXISTS (SELECT 1 FROM public.cambio_franja cf
                  WHERE cf.id_franja=f.id_franja AND cf.estado IN ('pendiente','revision'))
              AND f.inicio_utc <= :inicio
              AND mod(EXTRACT(EPOCH FROM (:inicio - f.inicio_utc)),
                      f.duracion_minutos * 60) = 0
              AND :inicio + f.duracion_minutos * interval '1 minute' <= f.fin_utc
              AND NOT EXISTS (
                  SELECT 1 FROM public.disponibilidad d
                  WHERE d.id_especialista = f.id_especialista
                    AND f.fecha BETWEEN d.fecha_inicio AND d.fecha_fin
                    AND d.dia_semana = EXTRACT(ISODOW FROM f.fecha)
              )
              AND NOT EXISTS (
                  SELECT 1 FROM public.excepcion_disponibilidad e
                  WHERE e.id_especialista = f.id_especialista AND e.fecha = f.fecha
              )
            ORDER BY f.id_franja
            LIMIT 1
        """), {"especialista": datos.id_especialista, "inicio": inicio})).mappings().one_or_none()
        if franja is None:
            raise HTTPException(409, "El horario no está disponible.")
        tarifa = (await db.execute(text("""
            SELECT precio_centavos FROM public.tarifa_especialista
            WHERE id_especialista=:especialista FOR SHARE
        """), {"especialista": datos.id_especialista})).scalar_one_or_none()
        if tarifa is None:
            raise HTTPException(409, "La especialista aún no configuró su tarifa.")
        fin = inicio + timedelta(minutes=int(franja["duracion_minutos"]))
        if datos.modalidad == "presencial":
            ubicacion, direccion = franja["ubicacion"], franja["direccion"]
            if not ubicacion or not direccion:
                raise HTTPException(409, "La especialista no tiene un consultorio configurado.")
        else:
            ubicacion, direccion = None, None

        insertada = (await db.execute(text(f"""
            INSERT INTO public.cita
                (id_paciente, id_especialista, id_franja, fecha_inicio, fecha_fin,
                 modalidad, estado, ubicacion, direccion, enlace_virtual, precio_centavos,
                 solicitud_vence)
            VALUES (:paciente, :especialista, :franja, :inicio, :fin,
                    :modalidad, 'pendiente', :ubicacion, :direccion, NULL, :precio, :vence)
            ON CONFLICT DO NOTHING
            RETURNING {CAMPOS_CITA}
        """), {"paciente": identity.patient_id, "especialista": datos.id_especialista,
                "franja": franja["id_franja"], "inicio": inicio, "fin": fin,
                "modalidad": datos.modalidad, "ubicacion": ubicacion,
                "direccion": direccion, "precio": tarifa, "vence": vencimiento_solicitud(ahora)}
        )).mappings().one_or_none()
        if insertada is None:
            raise HTTPException(409, "El horario ya no está disponible.")
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo registrar la cita.") from None
    return presentar(insertada, zona)


@router.post("/citas/{id_cita}/cancelar")
async def cancelar_cita(
    id_cita: int,
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
    reloj=Depends(reloj_cancelacion),
):
    """Permite cancelar a la paciente; la especialista debe proponer una reagenda."""
    if identity.role != "paciente":
        raise HTTPException(403, "La especialista no puede cancelar citas; debe proponer una reagenda.")
    columna = "id_paciente"
    identificador = identity.patient_id
    try:
        previo = (await db.execute(text(f"""
            SELECT id_paciente,id_especialista FROM public.cita
            WHERE id_cita = :cita AND {columna} = :id
        """), {"cita": id_cita, "id": identificador})).mappings().one_or_none()
        if previo is None:
            raise HTTPException(404, "Cita no encontrada.")
        await db.execute(text("SELECT pg_advisory_xact_lock(73643,:id)"), {"id": previo["id_especialista"]})
        await db.execute(text("SELECT pg_advisory_xact_lock(73644,:id)"), {"id": previo["id_paciente"]})
        relacion = (await db.execute(text("""
            SELECT id_reagenda,id_cita_original,id_cita_propuesta FROM public.reagenda_cita
            WHERE estado IN ('pendiente','preparando')
              AND (id_cita_original=:cita OR id_cita_propuesta=:cita)
        """), {"cita": id_cita})).mappings().one_or_none()
        otro = (relacion["id_cita_propuesta"] if relacion and relacion["id_cita_original"] == id_cita
                else relacion["id_cita_original"] if relacion else id_cita)
        bloqueadas = (await db.execute(text("""
            SELECT id_cita,id_paciente,id_especialista,modalidad,estado,fecha_inicio,fecha_fin,
                   solicitud_vence,pago_vence,estado_pago,operacion_meet,evento_meet,enlace_virtual
            FROM public.cita WHERE id_cita IN (:cita,:otro) ORDER BY id_cita FOR UPDATE
        """), {"cita": id_cita, "otro": otro})).mappings().all()
        por_id = {row["id_cita"]: row for row in bloqueadas}
        fila = por_id.get(id_cita)
        if (fila is None or fila[columna] != identificador or fila["id_paciente"] != previo["id_paciente"]
                or fila["id_especialista"] != previo["id_especialista"]):
            raise HTTPException(404, "Cita no encontrada.")
        if relacion:
            vinculada = por_id.get(otro)
            if (vinculada is None or vinculada["id_paciente"] != fila["id_paciente"]
                    or vinculada["id_especialista"] != fila["id_especialista"]):
                raise HTTPException(409, "La solicitud de reagenda requiere revisión.")
        ahora = reloj()
        retirar_meet = False
        if fila["estado"] == "pendiente":
            if (fila["solicitud_vence"] is None or ahora >= fila["solicitud_vence"]
                    or fila["modalidad"] not in ("presencial", "virtual", "por_definir")):
                raise HTTPException(409, "La solicitud no está vigente o requiere revisión.")
            if fila["operacion_meet"] or fila["evento_meet"] or fila["enlace_virtual"]:
                raise HTTPException(409, "La solicitud requiere revisión antes de cancelarse.")
        elif fila["estado"] == "pendiente_pago":
            if fila["pago_vence"] is None or ahora >= fila["pago_vence"]:
                raise HTTPException(409, "La reserva de pago venció o requiere revisión.")
            if fila["operacion_meet"] or fila["evento_meet"] or fila["enlace_virtual"]:
                raise HTTPException(409, "La cita requiere revisión antes de cancelarse.")
        elif fila["estado"] == "confirmada" and fila["modalidad"] == "presencial":
            pass
        elif fila["estado"] in ("preparando", "confirmada") and fila["modalidad"] == "virtual":
            try:
                operacion = operacion_verificada(fila["operacion_meet"], fila["evento_meet"])
            except ValueError:
                raise HTTPException(409, "La cita virtual requiere revisión antes de cancelarse.") from None
            retirar_meet = True
        else:
            raise HTTPException(409, "Esta cita todavía no admite cancelación.")
        if not puede_cancelar(fila["fecha_inicio"], ahora):
            raise HTTPException(409, "La cancelación requiere al menos dos horas de anticipación.")
        if relacion:
            if relacion["id_cita_original"] == id_cita:
                propuesta = por_id.get(relacion["id_cita_propuesta"])
                if propuesta and propuesta["estado"] == "pendiente":
                    await db.execute(text("""
                        UPDATE public.cita SET estado='cancelada',solicitud_vence=NULL WHERE id_cita=:cita
                    """), {"cita": relacion["id_cita_propuesta"]})
                elif propuesta and propuesta["estado"] == "preparando" and propuesta["modalidad"] == "virtual":
                    try:
                        operacion_propuesta = operacion_verificada(propuesta["operacion_meet"], propuesta["evento_meet"])
                    except ValueError:
                        raise HTTPException(409, "La reagenda virtual requiere revisión antes de cancelarse.") from None
                    await encolar_retiro(db, relacion["id_cita_propuesta"], operacion_propuesta,
                                         propuesta["fecha_inicio"], propuesta["fecha_fin"], ahora)
                    await db.execute(text("""
                        UPDATE public.cita SET estado='cancelada',solicitud_vence=NULL,
                            preparando_desde=NULL,meet_lease_hasta=NULL WHERE id_cita=:cita
                    """), {"cita": relacion["id_cita_propuesta"]})
                elif propuesta and propuesta["estado"] != "cancelada":
                    raise HTTPException(409, "La reagenda requiere revisión antes de cancelarse.")
            await db.execute(text("""
                UPDATE public.reagenda_cita SET estado='cancelada'
                WHERE id_reagenda=:id AND estado IN ('pendiente','preparando')
            """), {"id": relacion["id_reagenda"]})
            await descartar_por_reagendas(db, [relacion["id_reagenda"]])
        if retirar_meet:
            await encolar_retiro(db, id_cita, operacion, fila["fecha_inicio"], fila["fecha_fin"], ahora)
        await db.execute(text("""
            UPDATE public.cita SET estado = 'cancelada', solicitud_vence = NULL, pago_vence = NULL,
                estado_pago = CASE WHEN estado='pendiente_pago' THEN 'cancelado' ELSE estado_pago END,
                preparando_desde = NULL, meet_lease_hasta = NULL WHERE id_cita = :cita
        """), {"cita": id_cita})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo cancelar la cita.") from None
    resultado = {"id_cita": id_cita, "estado": "cancelada"}
    if retirar_meet:
        resultado["retiro_evento"] = "pendiente"
    return resultado


@router.get("/citas/{id_cita}/retiro-meet")
async def consultar_retiro_meet(
    id_cita: int,
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
):
    """Estado de retiro propio, sin exponer identificadores ni enlaces de Google."""
    columna = "id_paciente" if identity.role == "paciente" else "id_especialista"
    identificador = identity.patient_id if identity.role == "paciente" else identity.specialist_id
    try:
        fila = (await db.execute(text(f"""
            SELECT r.estado,r.requiere_verificacion,r.intentos,r.ultima_salida,r.proximo_intento
            FROM public.retiro_evento_meet r JOIN public.cita c ON c.id_cita=r.id_cita
            WHERE c.id_cita=:cita AND c.{columna}=:id
        """), {"cita": id_cita, "id": identificador})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el retiro del evento.") from None
    if fila is None:
        raise HTTPException(404, "Retiro no encontrado.")
    return {"id_cita": id_cita, **dict(fila)}


@router.post("/citas/{id_cita}/aceptar")
async def aceptar_solicitud(
    id_cita: int,
    datos: CitaAceptacion | None = None,
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
    auth_db: AsyncSession = Depends(get_auth_db),
    reloj=Depends(reloj_aceptacion),
):
    """Acepta solo una solicitud propia vigente con vencimiento explícito."""
    try:
        fila = (await db.execute(text("""
            SELECT c.estado, c.modalidad, c.fecha_inicio, c.solicitud_vence, c.precio_centavos,
                   c.operacion_meet, c.evento_meet, c.enlace_virtual,
                   EXISTS (SELECT 1 FROM public.contrapropuesta_cita p
                           WHERE p.id_cita_propuesta = c.id_cita) AS es_contrapropuesta,
                   EXISTS (SELECT 1 FROM public.reagenda_cita r
                           WHERE r.id_cita_propuesta = c.id_cita) AS es_reagenda
            FROM public.cita c
            WHERE c.id_cita = :cita AND c.id_especialista = :especialista
            FOR UPDATE OF c
        """), {"cita": id_cita, "especialista": identity.specialist_id})).mappings().one_or_none()
        if fila is None:
            raise HTTPException(404, "Solicitud no encontrada.")
        if (fila["estado"] != "pendiente" or fila["solicitud_vence"] is None
                or fila["es_contrapropuesta"] or fila["es_reagenda"]):
            raise HTTPException(409, "La cita no tiene una solicitud pendiente con plazo definido.")
        ahora = reloj()
        if ahora >= fila["solicitud_vence"] or ahora >= fila["fecha_inicio"]:
            raise HTTPException(409, "La solicitud ha vencido o la cita ya comenzó.")
        modalidad = datos.modalidad if datos is not None else fila["modalidad"]
        if modalidad not in ("presencial", "virtual"):
            raise HTTPException(422, "Selecciona la modalidad de la cita antes de aceptar.")
        if datos is not None:
            ubicacion = direccion = None
            if modalidad == "presencial":
                consultorio = (await db.execute(text("SELECT ubicacion,direccion FROM public.consultorio_especialista WHERE id_especialista=:id"),
                    {"id":identity.specialist_id})).mappings().one_or_none()
                if not consultorio or not consultorio["ubicacion"] or not consultorio["direccion"]:
                    raise HTTPException(409, "Configura tu consultorio antes de aceptar una cita presencial.")
                ubicacion, direccion = consultorio["ubicacion"], consultorio["direccion"]
            await db.execute(text("UPDATE public.cita SET modalidad=:modalidad,ubicacion=:ubicacion,direccion=:direccion WHERE id_cita=:id"),
                {"modalidad":modalidad,"ubicacion":ubicacion,"direccion":direccion,"id":id_cita})
        fila = dict(fila, modalidad=modalidad)
        if fila["precio_centavos"] > 0:
            estado, operacion, preparando = "pendiente_pago", None, None
            vence_pago = ahora + VIGENCIA_PAGO
            cuenta = (await auth_db.execute(text("""
                SELECT c.banco, c.titular, c.clabe, c.actualizada_en
                FROM public.cuenta_transferencia_especialista c
                WHERE c.id_especialista=:especialista
            """), {"especialista": identity.specialist_id})).mappings().one_or_none()
            await db.execute(text("""
                UPDATE public.cita SET estado=:estado, solicitud_vence=NULL,
                    estado_pago='pendiente', pago_vence=:vence,
                    operacion_meet=NULL, preparando_desde=NULL,
                    transferencia_banco=:banco, transferencia_titular=:titular,
                    transferencia_clabe=:clabe, transferencia_actualizada_en=:actualizada
                WHERE id_cita=:cita
            """), {"estado": estado, "vence": vence_pago, "cita": id_cita,
                    "banco": cuenta["banco"] if cuenta else None,
                    "titular": cuenta["titular"] if cuenta else None,
                    "clabe": cuenta["clabe"] if cuenta else None,
                    "actualizada": cuenta["actualizada_en"] if cuenta else None})
            await db.commit()
            return {"id_cita": id_cita, "estado": estado,
                    "precio_centavos": fila["precio_centavos"], "pago_vence": vence_pago}
        if fila["modalidad"] == "virtual":
            if fila["operacion_meet"] or fila["evento_meet"] or fila["enlace_virtual"]:
                raise HTTPException(409, "La solicitud virtual requiere revisión antes de aceptarla.")
            estado, operacion, preparando = "preparando", uuid4(), ahora
        elif fila["modalidad"] == "presencial":
            estado, operacion, preparando = "confirmada", None, None
        else:
            raise HTTPException(409, "La modalidad de la solicitud requiere revisión.")
        await db.execute(text("""
            UPDATE public.cita
            SET estado = :estado, solicitud_vence = NULL,
                operacion_meet = :operacion, preparando_desde = :preparando
            WHERE id_cita = :cita
        """), {"cita": id_cita, "estado": estado,
                "operacion": operacion, "preparando": preparando})
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except (SQLAlchemyError, OSError):
        await db.rollback()
        raise HTTPException(503, "No se pudo aceptar la solicitud.") from None
    return {"id_cita": id_cita, "estado": estado}


@router.get("/citas")
async def listar_citas(
    zona_horaria: str = Query(max_length=100),
    limite: int = Query(default=50, ge=1, le=100),
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
    patients_db: AsyncSession = Depends(get_patients_db),
    auth_db: AsyncSession = Depends(get_auth_db),
):
    """Lista solo las citas propias de la cuenta autenticada."""
    zona = zona_solicitada(zona_horaria)
    columna = "id_paciente" if identity.role == "paciente" else "id_especialista"
    identificador = identity.patient_id if identity.role == "paciente" else identity.specialist_id
    filtro_vigencia_especialista = "" if identity.role == "paciente" else """
        AND (estado <> 'cancelada' OR meet_preparacion_fallida)
        AND NOT (estado = 'pendiente' AND (
            solicitud_vence IS NULL OR fecha_inicio <= statement_timestamp()
            OR solicitud_vence <= statement_timestamp()))
        AND NOT (estado = 'pendiente_pago' AND (
            pago_vence IS NULL OR fecha_inicio <= statement_timestamp()
            OR pago_vence <= statement_timestamp()))
    """
    campos_meet = "" if identity.role == "paciente" else """
        , meet_preparacion_fallida,
        COALESCE(estado = 'preparando' AND preparando_desde <= statement_timestamp() - CAST(:plazo_meet AS interval), false)
            AS meet_preparacion_demora
    """
    params = {"id": identificador, "limite": limite}
    if campos_meet:
        params["plazo_meet"] = PREPARACION_MAXIMA
    try:
        filas = (await db.execute(text(f"""
            SELECT {CAMPOS_CITA}{campos_meet}
            FROM public.cita
            WHERE {columna} = :id
              {filtro_vigencia_especialista}
            ORDER BY fecha_inicio DESC, id_cita DESC
            LIMIT :limite
        """), params)).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las citas.") from None
    profesional = identity.role == "especialista"
    cuentas = await cuentas_de_pacientes(filas, patients_db, auth_db) if profesional else {}
    return {"citas": [presentar(fila, zona, cuentas.get(fila["id_paciente"]), profesional=profesional)
                      for fila in filas]}


@router.get("/citas/{id_cita}")
async def consultar_cita(
    id_cita: int,
    zona_horaria: str = Query(max_length=100),
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
    patients_db: AsyncSession = Depends(get_patients_db),
    auth_db: AsyncSession = Depends(get_auth_db),
):
    zona = zona_solicitada(zona_horaria)
    columna = "id_paciente" if identity.role == "paciente" else "id_especialista"
    identificador = identity.patient_id if identity.role == "paciente" else identity.specialist_id
    try:
        fila = (await db.execute(text(f"""
            SELECT {CAMPOS_CITA}
            FROM public.cita
            WHERE id_cita = :cita AND {columna} = :id
        """), {"cita": id_cita, "id": identificador})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar la cita.") from None
    if fila is None:
        raise HTTPException(404, "Cita no encontrada.")
    profesional = identity.role == "especialista"
    cuentas = await cuentas_de_pacientes([fila], patients_db, auth_db) if profesional else {}
    return presentar(fila, zona, cuentas.get(fila["id_paciente"]), profesional=profesional)


@router.get("/acceso-virtual")
async def acceso_virtual(
    zona_horaria: str = Query(max_length=100),
    identity: Patient = Depends(patient_identity),
    db: AsyncSession = Depends(get_db),
    ahora=Depends(instante_actual),
):
    """Citas virtuales confirmadas aún no finalizadas, para que el paciente elija."""
    zona = zona_solicitada(zona_horaria)
    try:
        filas = (await db.execute(text("""
            SELECT id_cita, id_especialista, fecha_inicio, fecha_fin
            FROM public.cita
            WHERE id_paciente = :paciente AND modalidad = 'virtual'
              AND estado = 'confirmada' AND fecha_fin > :ahora
            ORDER BY fecha_inicio, id_cita
            LIMIT 100
        """), {"paciente": identity.patient_id, "ahora": ahora})).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar el acceso virtual.") from None
    return {"zona_horaria": str(zona), "citas": [{
        "id_cita": fila["id_cita"],
        "id_especialista": fila["id_especialista"],
        "inicio_utc": fila["fecha_inicio"],
        "fin_utc": fila["fecha_fin"],
        "inicio_local": fila["fecha_inicio"].astimezone(zona),
        "fin_local": fila["fecha_fin"].astimezone(zona),
    } for fila in filas]}


@router.get("/citas/{id_cita}/conferencia")
async def obtener_conferencia(
    id_cita: int,
    identity: AgendaIdentity = Depends(agenda_identity),
    db: AsyncSession = Depends(get_db),
    ahora=Depends(instante_actual),
):
    """Revalida propiedad, estado y vigencia antes de entregar el enlace."""
    columna = "id_paciente" if identity.role == "paciente" else "id_especialista"
    identificador = identity.patient_id if identity.role == "paciente" else identity.specialist_id
    try:
        fila = (await db.execute(text(f"""
            SELECT modalidad, estado, fecha_fin, enlace_virtual
            FROM public.cita
            WHERE id_cita = :cita AND {columna} = :usuario
        """), {"cita": id_cita, "usuario": identificador})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar la conferencia.") from None
    if fila is None:
        raise HTTPException(404, "Cita no encontrada.")
    if fila["modalidad"] != "virtual" or fila["estado"] != "confirmada" or not fila["enlace_virtual"]:
        raise HTTPException(409, "La conferencia todavía no está disponible.")
    if fila["fecha_fin"] <= ahora:
        raise HTTPException(409, "La cita ya finalizó.")
    return {"id_cita": id_cita, "enlace": fila["enlace_virtual"]}
