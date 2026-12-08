"""Read-only diary access scoped to the professional when enabled."""
import os
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from app.modules.autenticacion.database import connection as auth_connection
from app.modules.autenticacion.service import authenticated_user_id, security, _rol_por_tipo
from .routes import database, public, validate_filters
from app.modules.paciente.access import enabled, active_nutritionist, assigned_users


def no_store(response: Response):
    response.headers['Cache-Control'] = 'no-store'


router = APIRouter(tags=['Diario compartido'], dependencies=[Depends(no_store)])


def nutritionist():
    with auth_connection() as conn:
        rows = conn.execute('SELECT u.id_usuario,u.nombre,u.tipo FROM public.usuario u JOIN public.especialistas e USING(id_usuario) WHERE e.estado=true').fetchall()
    candidates = [row for row in rows if _rol_por_tipo(row['tipo']) == 'Nutrióloga']
    if not candidates:
        raise HTTPException(503, 'No hay una nutrióloga activa disponible para consultar el diario.')
    if len(candidates) != 1:
        raise HTTPException(409, 'Hay más de una nutrióloga activa. Revisa la configuración antes de compartir.')
    row = candidates[0]
    return dict(id=row['id_usuario'], nombre=row['nombre'], rol='Nutrióloga')


def professional(credentials=Depends(security)):
    user_id = authenticated_user_id(credentials)
    if enabled():
        return active_nutritionist(user_id)
    if nutritionist()['id'] != user_id:
        raise HTTPException(403, 'El diario compartido es exclusivo de la nutrióloga activa.')
    return user_id


def shared_summary_entries(patient_id, start, end, limit, max_chars):
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        return conn.execute(
            '''SELECT (d.fecha_hora AT TIME ZONE 'America/Mazatlan')::date AS fecha,
                      left(entry.texto, %s) AS texto,
                      (length(entry.texto) > %s OR coalesce(length(d.alimentos), 0) > 260
                       OR coalesce(length(d.otro_estado_emocional), 0) > 100
                       OR coalesce(length(d.pensamientos_post_comida), 0) > 260) AS recortada'''
            + ''' FROM public.diario d
                CROSS JOIN LATERAL (SELECT concat_ws(chr(10),
                    'Momento: ' || d.tipo_toma,
                    'Alimentos: ' || left(d.alimentos, 260),
                    'Hambre: ' || d.hambre_inicial || '/10, tipo: ' || d.tipo_hambre,
                    'Emociones: ' || coalesce(nullif(array_to_string(d.emociones, ', '), ''), d.estado_emocional),
                    'Otra emoción: ' || nullif(left(d.otro_estado_emocional, 100), ''),
                    'Saciedad: ' || d.saciedad_final || '/10',
                    'Reflexión: ' || left(d.pensamientos_post_comida, 260)
                ) AS texto) entry
                WHERE d.id_paciente=%s
                  AND d.fecha_hora >= (%s::date::timestamp AT TIME ZONE 'America/Mazatlan')
                  AND d.fecha_hora < ((%s::date + 1)::timestamp AT TIME ZONE 'America/Mazatlan')
                ORDER BY d.fecha_hora DESC, d.id_diario DESC LIMIT %s''',
            (max_chars, max_chars, patient_id, start, end, limit),
        ).fetchall()


def scoped_patient_ids(specialist):
    users = assigned_users(specialist)
    if users is None:
        return None
    with database(os.getenv('PATIENTS_DB_NAME', 'patients_db')) as conn:
        return [r['id_paciente'] for r in conn.execute('SELECT id_paciente FROM public.paciente WHERE id_usuario=ANY(%s)', (users,)).fetchall()]


@router.get('/especialista/diario')
def shared_entries(limit: int = Query(50,ge=1,le=100), offset: int = Query(0,ge=0),
                   paciente: int | None = Query(default=None,gt=0), desde: datetime | None = None, hasta: datetime | None = None, momento: str | None = None, specialist=Depends(professional)):
    validate_filters(desde,hasta,momento)
    permitted = scoped_patient_ids(specialist)
    if permitted is not None and paciente is not None and paciente not in permitted:
        raise HTTPException(404, 'La paciente no está disponible para tu cuenta.')
    params = []
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        query = ' FROM public.diario d WHERE TRUE'
        if permitted is not None:
            query += ' AND d.id_paciente=ANY(%s)'
            params.append(permitted)
        for condition,value in (('d.id_paciente=%s',paciente),('d.fecha_hora >= %s',desde),('d.fecha_hora < %s',hasta),('d.tipo_toma=%s',momento)):
            if value is not None:
                query += ' AND ' + condition
                params.append(value)
        total = conn.execute('SELECT count(*) AS n' + query, params).fetchone()['n']
        rows = conn.execute('SELECT d.*' + query + ' ORDER BY d.fecha_hora DESC,d.id_diario DESC LIMIT %s OFFSET %s', [*params,limit,offset]).fetchall()
    with database(os.getenv('PATIENTS_DB_NAME', 'patients_db')) as conn:
        names = {row['id_paciente']:row['nombre'] for row in conn.execute('SELECT id_paciente,nombre FROM public.paciente WHERE id_paciente=ANY(%s)', ([row['id_paciente'] for row in rows],)).fetchall()}
    return {'entradas':[{**public(row),'pacienteNombre':names.get(row['id_paciente'],'Paciente')} for row in rows], 'total':total}


@router.get('/especialista/diario/{entry_id}')
def shared_detail(entry_id: int, paciente: int | None = Query(default=None,gt=0), specialist=Depends(professional)):
    permitted = scoped_patient_ids(specialist)
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        row = conn.execute('SELECT * FROM public.diario WHERE id_diario=%s', (entry_id,)).fetchone()
    if row is None or (permitted is not None and row['id_paciente'] not in permitted) or (paciente is not None and row['id_paciente'] != paciente):
        raise HTTPException(404, 'El registro no está disponible para tu cuenta.')
    return public(row)
