"""Published activity catalogue and patient applications."""
from fastapi import APIRouter, Depends, File, Query, Response, UploadFile

from app.modules.autenticacion.service import security
from app.modules.talleres.database import connection
from app.modules.talleres.service import (
    ESTADO_SOLICITUD, OCUPA_CUPO, RESERVA_PAGO_VIGENTE, _paciente, calendario_publico, request_join,
)
from . import pagos

router = APIRouter(prefix="/api/v1/actividades", tags=["Actividades próximas"])
UPCOMING = """t.estado = 'Publicado'
              AND (t.fecha_inicio IS NULL
                   OR t.fecha_inicio >= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date)"""


def patient_account(credentials=Depends(security)):
    return _paciente(credentials)


@router.get("/proximas")
def upcoming(response: Response, q: str = Query("", max_length=120),
             limit: int = Query(12, ge=1, le=50), offset: int = Query(0, ge=0),
             account=Depends(patient_account)):
    response.headers["Cache-Control"] = "no-store"
    term = q.strip()
    match = "(" + UPCOMING + f""" OR (t.estado <> 'Borrador' AND EXISTS (
        SELECT 1 FROM public.taller_inscripcion i
        WHERE i.id_taller = t.id_taller AND i.id_paciente = %s AND {RESERVA_PAGO_VIGENTE}
    ))) AND (%s = '' OR strpos(lower(t.nombre), lower(%s)) > 0)"""
    with connection() as conn:
        total = conn.execute("SELECT count(*) AS n FROM public.taller t WHERE " + match,
                             (account["id_usuario"], term, term)).fetchone()["n"]
        rows = conn.execute(
            f"""SELECT t.id_taller AS id, t.nombre, t.descripcion, t.fecha_inicio, t.fecha_fin,
                      t.modalidad, t.cupo_maximo, t.palabras_clave, t.tipo_programa,
                      t.hora_inicio, t.ponente, t.numero_sesiones, t.calendario, t.precio_centavos, t.sede,
                      greatest(t.cupo_maximo - (SELECT count(*) FROM public.taller_inscripcion i
                        WHERE i.id_taller = t.id_taller AND {OCUPA_CUPO}), 0) AS lugares_disponibles,
                      coalesce(i.estado = 'Aceptada', false) AS inscrita,
                      {ESTADO_SOLICITUD} AS solicitud,
                      i.reserva_pago_hasta, i.precio_reservado_centavos
               FROM public.taller t
               LEFT JOIN public.taller_inscripcion i
                 ON i.id_taller = t.id_taller AND i.id_paciente = %s
               WHERE """ + match
            + " ORDER BY t.fecha_inicio NULLS LAST, t.id_taller LIMIT %s OFFSET %s",
            (account["id_usuario"], account["id_usuario"], term, term, limit, offset),
        ).fetchall()
    for row in rows:
        row["calendario"] = calendario_publico(row["calendario"])
    return {"actividades": rows, "total": total}


@router.post("/{activity_id}/solicitudes", status_code=201)
def apply(activity_id: int, credentials=Depends(security)):
    return request_join(credentials, activity_id, upcoming_only=True)


@router.get("/{activity_id}/pago")
def estado_pago(activity_id: int, response: Response, credentials=Depends(security)):
    response.headers["Cache-Control"] = "no-store"
    return pagos.estado_pago(credentials, activity_id)


@router.post("/{activity_id}/pago/comprobante", status_code=201)
def adjuntar_comprobante(activity_id: int, archivo: UploadFile = File(...), credentials=Depends(security)):
    return pagos.adjuntar_comprobante(credentials, activity_id, archivo)


@router.get("/{activity_id}/pagos/{patient_id}/comprobante/{version}")
def descargar_comprobante(activity_id: int, patient_id: int, version: int, credentials=Depends(security)):
    return pagos.descargar_comprobante(credentials, activity_id, patient_id, version)


@router.patch("/{activity_id}/pagos/{patient_id}")
def resolver_pago(activity_id: int, patient_id: int, decision: pagos.DecisionPago, credentials=Depends(security)):
    return pagos.resolver_pago(credentials, activity_id, patient_id, decision)
