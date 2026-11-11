"""Published activity catalogue and patient applications."""
from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.modules.autenticacion.service import security
from app.modules.talleres.database import connection
from app.modules.talleres.service import _paciente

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
                      t.modalidad, t.cupo_maximo,
                      greatest(t.cupo_maximo - (SELECT count(*) FROM public.taller_inscripcion i
                        WHERE i.id_taller = t.id_taller), 0) AS lugares_disponibles,
                      EXISTS(SELECT 1 FROM public.taller_inscripcion i
                        WHERE i.id_taller = t.id_taller AND i.id_paciente = %s) AS inscrita,
                      (SELECT s.estado FROM public.taller_solicitud s
                        WHERE s.id_taller = t.id_taller AND s.id_paciente = %s) AS solicitud
               FROM public.taller t WHERE """ + match
            + " ORDER BY t.fecha_inicio NULLS LAST, t.id_taller LIMIT %s OFFSET %s",
            (account["id_usuario"], account["id_usuario"], term, term, limit, offset),
        ).fetchall()
    return {"actividades": rows, "total": total}


@router.post("/{activity_id}/solicitudes", status_code=201)
def apply(activity_id: int, account=Depends(patient_account)):
    patient_id = account["id_usuario"]
    with connection() as conn:
        activity = conn.execute(
            "SELECT t.id_taller, t.cupo_maximo, (" + UPCOMING
            + ") AS disponible FROM public.taller t WHERE t.id_taller = %s FOR UPDATE",
            (activity_id,),
        ).fetchone()
        if activity is None:
            raise HTTPException(404, "La actividad no está disponible.")
        if conn.execute("SELECT 1 FROM public.taller_inscripcion WHERE id_taller=%s AND id_paciente=%s",
                        (activity_id, patient_id)).fetchone():
            return {"estado": "inscrita"}
        existing = conn.execute(
            "SELECT estado FROM public.taller_solicitud WHERE id_taller=%s AND id_paciente=%s",
            (activity_id, patient_id),
        ).fetchone()
        if existing:
            return existing
        if not activity["disponible"]:
            raise HTTPException(409, "La actividad ya no admite solicitudes.")
        occupied = conn.execute("SELECT count(*) AS n FROM public.taller_inscripcion WHERE id_taller=%s",
                                (activity_id,)).fetchone()["n"]
        if occupied >= activity["cupo_maximo"]:
            raise HTTPException(409, "Esta actividad ya no tiene lugares disponibles.")
        return conn.execute(
            """INSERT INTO public.taller_solicitud(id_taller, id_paciente)
               VALUES (%s, %s) RETURNING estado""", (activity_id, patient_id),
        ).fetchone()
