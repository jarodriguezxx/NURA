"""Published activity catalogue and patient applications."""
from fastapi import APIRouter, Depends, Query, Response

from app.modules.autenticacion.service import security
from app.modules.talleres.database import connection
from app.modules.talleres.service import _paciente, calendario_publico, request_join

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
    match = UPCOMING + " AND (%s = '' OR strpos(lower(t.nombre), lower(%s)) > 0)"
    with connection() as conn:
        total = conn.execute("SELECT count(*) AS n FROM public.taller t WHERE " + match,
                             (term, term)).fetchone()["n"]
        rows = conn.execute(
            """SELECT t.id_taller AS id, t.nombre, t.descripcion, t.fecha_inicio, t.fecha_fin,
                      t.modalidad, t.cupo_maximo, t.palabras_clave, t.tipo_programa,
                      t.hora_inicio, t.ponente, t.numero_sesiones, t.calendario, t.precio_centavos, t.sede,
                      greatest(t.cupo_maximo - (SELECT count(*) FROM public.taller_inscripcion i
                        WHERE i.id_taller = t.id_taller AND i.estado = 'Aceptada'), 0) AS lugares_disponibles,
                      coalesce(inscripcion.estado = 'Aceptada', false) AS inscrita,
                      inscripcion.estado AS solicitud
               FROM public.taller t
               LEFT JOIN public.taller_inscripcion inscripcion
                 ON inscripcion.id_taller = t.id_taller AND inscripcion.id_paciente = %s
               WHERE """ + match
            + " ORDER BY t.fecha_inicio NULLS LAST, t.id_taller LIMIT %s OFFSET %s",
            (account["id_usuario"], term, term, limit, offset),
        ).fetchall()
    for row in rows:
        row["calendario"] = calendario_publico(row["calendario"])
    return {"actividades": rows, "total": total}


@router.post("/{activity_id}/solicitudes", status_code=201)
def apply(activity_id: int, credentials=Depends(security)):
    return request_join(credentials, activity_id, upcoming_only=True)
