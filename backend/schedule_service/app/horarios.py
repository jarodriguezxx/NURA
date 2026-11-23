"""Consulta de bloques libres, sin reservar citas."""
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_auth_db, get_db
from app.plazos_citas import VIGENCIA_SOLICITUD
from app.security import Patient, Specialist, patient_identity, specialist_identity
from app.zonas import hora_local_a_utc, validar_zona_iana

MAX_DIAS_CONSULTA = 31
MAX_DIAS_CALENDARIO = 42
MAX_HORARIOS = 5000
router = APIRouter(prefix="/api/agenda/horarios", tags=["Horarios para pacientes"])


def instante_actual():
    return datetime.now(timezone.utc)


def rango_consulta(fecha_inicio: date, fecha_fin: date, zona_horaria: str, max_dias=MAX_DIAS_CONSULTA):
    if not 1 <= (fecha_fin - fecha_inicio).days + 1 <= max_dias:
        raise ValueError(f"Consulta entre 1 y {max_dias} días inclusive.")
    # Fechas de calendario del paciente, incluyendo la fecha final completa.
    inicio = hora_local_a_utc(datetime.combine(fecha_inicio, time.min), zona_horaria)
    fin = hora_local_a_utc(datetime.combine(fecha_fin + timedelta(days=1), time.min), zona_horaria)
    return inicio, fin


@router.get("")
async def consultar_horarios(
    id_especialista: int = Query(gt=0, le=2147483647),
    fecha_inicio: date = Query(),
    fecha_fin: date = Query(),
    zona_horaria: str = Query(max_length=100),
    identity: Patient = Depends(patient_identity),
    auth_db: AsyncSession = Depends(get_auth_db),
    db: AsyncSession = Depends(get_db),
    ahora: datetime = Depends(instante_actual),
):
    rango = validar_periodo(fecha_inicio, fecha_fin, zona_horaria, MAX_DIAS_CONSULTA)
    try:
        specialist = await auth_db.execute(text("""
            SELECT e.id_especialista
            FROM public.especialistas e JOIN public.usuario u ON u.id_usuario = e.id_usuario
            WHERE e.id_especialista = :id AND e.estado = true
              AND lower(trim(u.tipo)) IN ('nutrióloga', 'psicóloga')
        """), {"id": id_especialista})
        if specialist.scalar_one_or_none() is None:
            raise HTTPException(404, "Especialista no disponible.")
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudo consultar la especialista.") from None
    return await horarios_libres(db, id_especialista, identity.patient_id, zona_horaria, ahora, rango)


@router.get("/propios")
async def consultar_horarios_propios(
    fecha_inicio: date = Query(),
    fecha_fin: date = Query(),
    zona_horaria: str = Query(max_length=100),
    identity: Specialist = Depends(specialist_identity),
    db: AsyncSession = Depends(get_db),
    ahora: datetime = Depends(instante_actual),
):
    rango = validar_periodo(fecha_inicio, fecha_fin, zona_horaria, MAX_DIAS_CALENDARIO)
    return await horarios_libres(db, identity.specialist_id, None, zona_horaria, ahora, rango)


def validar_periodo(fecha_inicio, fecha_fin, zona_horaria, max_dias):
    try:
        inicio, fin = rango_consulta(fecha_inicio, fecha_fin, zona_horaria, max_dias)
        zona = validar_zona_iana(zona_horaria)
    except (ValueError, OverflowError):
        raise HTTPException(422, f"Indica una zona IANA y un período válido de hasta {max_dias} días, con límites locales inequívocos.") from None

    return inicio, fin, zona


async def horarios_libres(db, id_especialista, id_paciente, zona_horaria, ahora, rango):
    inicio, fin, zona = rango
    try:
        result = await db.execute(text("""
            WITH bloques AS (
                SELECT f.id_franja, f.duracion_minutos,
                       CASE WHEN consultorio.id_especialista IS NOT NULL
                            THEN ARRAY['presencial', 'virtual']::text[]
                            ELSE ARRAY['virtual']::text[] END AS modalidades,
                       consultorio.ubicacion, consultorio.direccion,
                       paso.inicio AS inicio_utc,
                       paso.inicio + f.duracion_minutos * interval '1 minute' AS fin_utc
                FROM public.franja_disponibilidad f
                LEFT JOIN public.consultorio_especialista consultorio
                    ON consultorio.id_especialista = f.id_especialista
                CROSS JOIN LATERAL generate_series(
                    f.inicio_utc,
                    f.fin_utc - f.duracion_minutos * interval '1 minute',
                    f.duracion_minutos * interval '1 minute'
                ) AS paso(inicio)
                WHERE f.id_especialista = :id
                  AND f.reservable = true
                  AND NOT EXISTS (SELECT 1 FROM public.cambio_franja cf
                      WHERE cf.id_franja=f.id_franja AND cf.estado IN ('pendiente','revision'))
                  AND f.inicio_utc < :fin AND f.fin_utc > :inicio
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
            )
            SELECT b.id_franja, b.duracion_minutos, b.modalidades, b.ubicacion, b.direccion,
                   b.inicio_utc, b.fin_utc
            FROM bloques b
            WHERE b.inicio_utc >= :inicio AND b.inicio_utc < :fin AND b.inicio_utc >= :ahora
              AND NOT EXISTS (
                  SELECT 1 FROM public.cita c
                  WHERE (c.id_especialista = :id OR c.id_paciente = :paciente)
                    AND c.estado <> 'cancelada'
                    AND c.fecha_inicio < b.fin_utc AND c.fecha_fin > b.inicio_utc
              )
            ORDER BY b.inicio_utc, b.id_franja
            LIMIT :limite
        """), {"id": id_especialista, "paciente": id_paciente, "inicio": inicio,
                "fin": fin, "ahora": ahora + VIGENCIA_SOLICITUD, "limite": MAX_HORARIOS + 1})
        rows = result.mappings().all()
    except (SQLAlchemyError, OSError):
        raise HTTPException(503, "No se pudieron consultar los horarios. Verifica las bases y la migración 005.") from None
    if len(rows) > MAX_HORARIOS:
        raise HTTPException(422, "La consulta supera 5.000 horarios. Reduce el período; no se devuelven resultados truncados.")
    return {"id_especialista": id_especialista, "zona_horaria": zona_horaria,
            "horarios": [{**dict(row), "inicio_local": row["inicio_utc"].astimezone(zona),
                           "fin_local": row["fin_utc"].astimezone(zona)} for row in rows]}
