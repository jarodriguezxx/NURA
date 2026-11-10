"""Reserva y consulta de citas propias; sin cancelación ni reagendamiento."""
from datetime import timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_auth_db, get_db, get_patients_db
from app.horarios import instante_actual
from app.schemas.cita import CitaCreate
from app.security import AgendaIdentity, Patient, agenda_identity, patient_identity
from app.zonas import validar_zona_iana

router = APIRouter(prefix="/api/agenda", tags=["Citas"])

CAMPOS_CITA = """
    id_cita, id_paciente, id_especialista, id_franja, modalidad, estado,
    ubicacion, direccion, fecha_inicio, fecha_fin,
    (enlace_virtual IS NOT NULL) AS tiene_enlace
"""


def presentar(fila, zona, nombre_paciente=None, *, profesional=False):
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
        "conferencia_lista": bool(fila["modalidad"] == "virtual"
                                  and fila["estado"] == "confirmada" and fila["tiene_enlace"]),
    }
    if profesional:
        data["nombre_paciente"] = nombre_paciente
    return data


async def nombres_de_pacientes(filas, patients_db, auth_db):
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
    por_usuario = {row["id_usuario"]: row["nombre"] for row in nombres}
    return {row["id_paciente"]: por_usuario.get(row["id_usuario"]) for row in vinculos}


def zona_solicitada(valor: str):
    try:
        return validar_zona_iana(valor)
    except ValueError:
        raise HTTPException(422, "Indica una zona horaria IANA válida.") from None


@router.post("/citas", status_code=201)
async def crear_cita(
    datos: CitaCreate,
    identity: Patient = Depends(patient_identity),
    auth_db: AsyncSession = Depends(get_auth_db),
    db: AsyncSession = Depends(get_db),
    ahora=Depends(instante_actual),
):
    """Reserva un bloque publicado; la exclusión de PostgreSQL decide las carreras."""
    zona = zona_solicitada(datos.zona_horaria)
    inicio = datos.inicio_utc
    if inicio < ahora:
        raise HTTPException(409, "El horario ya no está disponible.")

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
        franja = (await db.execute(text("""
            SELECT f.id_franja, f.duracion_minutos, f.modalidades, f.ubicacion, f.direccion
            FROM public.franja_disponibilidad f
            WHERE f.id_especialista = :especialista
              AND f.modalidades IS NOT NULL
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
        if datos.modalidad not in (franja["modalidades"] or []):
            raise HTTPException(409, "La modalidad solicitada no está habilitada para este horario.")

        fin = inicio + timedelta(minutes=int(franja["duracion_minutos"]))
        if datos.modalidad == "presencial":
            ubicacion, direccion = franja["ubicacion"], franja["direccion"]
            if not ubicacion or not direccion:
                raise HTTPException(409, "La franja presencial no tiene ubicación completa.")
            estado, operacion, preparando = "confirmada", None, None
        else:
            # Retiene el horario mientras el worker prepara un Meet real.
            ubicacion, direccion = None, None
            estado, operacion, preparando = "preparando", uuid4(), ahora

        insertada = (await db.execute(text(f"""
            INSERT INTO public.cita
                (id_paciente, id_especialista, id_franja, fecha_inicio, fecha_fin,
                 modalidad, estado, ubicacion, direccion, enlace_virtual,
                 operacion_meet, preparando_desde)
            VALUES (:paciente, :especialista, :franja, :inicio, :fin,
                    :modalidad, :estado, :ubicacion, :direccion, NULL,
                    :operacion, :preparando)
            ON CONFLICT DO NOTHING
            RETURNING {CAMPOS_CITA}
        """), {"paciente": identity.patient_id, "especialista": datos.id_especialista,
                "franja": franja["id_franja"], "inicio": inicio, "fin": fin,
                "modalidad": datos.modalidad, "estado": estado, "ubicacion": ubicacion,
                "direccion": direccion, "operacion": operacion, "preparando": preparando}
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
    try:
        filas = (await db.execute(text(f"""
            SELECT {CAMPOS_CITA}
            FROM public.cita
            WHERE {columna} = :id
            ORDER BY fecha_inicio DESC, id_cita DESC
            LIMIT :limite
        """), {"id": identificador, "limite": limite})).mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar las citas.") from None
    profesional = identity.role == "especialista"
    nombres = await nombres_de_pacientes(filas, patients_db, auth_db) if profesional else {}
    return {"citas": [presentar(fila, zona, nombres.get(fila["id_paciente"]), profesional=profesional)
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
    nombres = await nombres_de_pacientes([fila], patients_db, auth_db) if profesional else {}
    return presentar(fila, zona, nombres.get(fila["id_paciente"]), profesional=profesional)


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
    identity: Patient = Depends(patient_identity),
    db: AsyncSession = Depends(get_db),
    ahora=Depends(instante_actual),
):
    """Revalida propiedad, estado y vigencia antes de entregar el enlace."""
    try:
        fila = (await db.execute(text("""
            SELECT modalidad, estado, fecha_fin, enlace_virtual
            FROM public.cita
            WHERE id_cita = :cita AND id_paciente = :paciente
        """), {"cita": id_cita, "paciente": identity.patient_id})).mappings().one_or_none()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar la conferencia.") from None
    if fila is None:
        raise HTTPException(404, "Cita no encontrada.")
    if fila["modalidad"] != "virtual" or fila["estado"] != "confirmada" or not fila["enlace_virtual"]:
        raise HTTPException(409, "La conferencia todavía no está disponible.")
    if fila["fecha_fin"] <= ahora:
        raise HTTPException(409, "La cita ya finalizó.")
    return {"id_cita": id_cita, "enlace": fila["enlace_virtual"]}
