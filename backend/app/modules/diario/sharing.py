"""Per-entry consent. Assignment and consent changes share one database transaction."""
import os
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict
from app.modules.autenticacion.database import connection as auth_connection
from app.modules.autenticacion.service import authenticated_user_id, security, _rol_por_tipo
from .routes import database, patient, public, validate_filters


def no_store(response: Response):
    response.headers['Cache-Control'] = 'no-store'


router = APIRouter(tags=['Diario compartido'], dependencies=[Depends(no_store)])


class Permission(BaseModel):
    model_config = ConfigDict(extra='forbid')
    autorizar: bool


def nutritionist():
    with auth_connection() as conn:
        rows = conn.execute('SELECT u.id_usuario,u.nombre,u.tipo FROM public.usuario u JOIN public.especialistas e USING(id_usuario) WHERE e.estado=true').fetchall()
    candidates = [row for row in rows if _rol_por_tipo(row['tipo']) == 'Nutrióloga']
    if not candidates:
        raise HTTPException(503, 'No hay una nutrióloga activa disponible para compartir el diario.')
    if len(candidates) != 1:
        raise HTTPException(409, 'Hay más de una nutrióloga activa. Revisa la configuración antes de compartir.')
    row = candidates[0]
    return dict(id=row['id_usuario'], nombre=row['nombre'], rol='Nutrióloga')


def automatic_assignment(conn, owner, specialist):
    # Serialize automatic care relationships without granting consent to any entry.
    conn.execute('SELECT pg_advisory_xact_lock(71483,%s)', (owner,))
    conn.execute('UPDATE public.diario_asignacion SET activa=false WHERE id_paciente=%s AND id_especialista<>%s AND activa', (owner,specialist))
    conn.execute('UPDATE public.diario_permiso SET revocada_en=now() WHERE id_paciente=%s AND id_especialista<>%s AND revocada_en IS NULL', (owner,specialist))
    conn.execute('INSERT INTO public.diario_asignacion(id_paciente,id_especialista,activa) VALUES (%s,%s,true) ON CONFLICT (id_paciente,id_especialista) DO UPDATE SET activa=true', (owner,specialist))


def professional(credentials=Depends(security)):
    user_id = authenticated_user_id(credentials)
    if nutritionist()['id'] != user_id:
        raise HTTPException(403, 'El diario compartido es exclusivo de la nutrióloga activa.')
    return user_id


@router.get('/diario/{entry_id}/permisos')
def permissions(entry_id: int, owner=Depends(patient)):
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        if conn.execute('SELECT 1 FROM public.diario WHERE id_diario=%s AND id_paciente=%s', (entry_id,owner)).fetchone() is None:
            raise HTTPException(404, 'No se encontró el registro.')
        try:
            info = nutritionist()
        except HTTPException as error:
            if error.status_code in (409,503):
                return {'especialistas':[], 'aviso':error.detail}
            raise
        automatic_assignment(conn, owner, info['id'])
        row = conn.execute('SELECT autorizada_en FROM public.diario_permiso WHERE id_diario=%s AND id_especialista=%s AND revocada_en IS NULL', (entry_id,info['id'])).fetchone()
    return {'especialistas':[{**info, 'autorizada':row is not None, 'autorizada_en':row['autorizada_en'] if row else None}]}


@router.post('/diario/{entry_id}/permisos/{specialist_id}')
def consent(entry_id: int, specialist_id: int, data: Permission, owner=Depends(patient)):
    if data.autorizar and nutritionist()['id'] != specialist_id:
        raise HTTPException(403, 'Solo puedes compartir con la nutrióloga activa.')
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        if data.autorizar:
            if conn.execute('SELECT 1 FROM public.diario WHERE id_diario=%s AND id_paciente=%s', (entry_id,owner)).fetchone() is None:
                raise HTTPException(404, 'No se encontró el registro.')
            automatic_assignment(conn, owner, specialist_id)
        assignment = conn.execute('SELECT activa FROM public.diario_asignacion WHERE id_paciente=%s AND id_especialista=%s FOR UPDATE', (owner,specialist_id)).fetchone()
        if assignment is None or (data.autorizar and not assignment['activa']):
            raise HTTPException(403, 'La especialista no está asignada a tu atención.')
        if conn.execute('SELECT 1 FROM public.diario WHERE id_diario=%s AND id_paciente=%s FOR UPDATE', (entry_id,owner)).fetchone() is None:
            raise HTTPException(404, 'No se encontró el registro.')
        if data.autorizar:
            conn.execute('INSERT INTO public.diario_permiso(id_diario,id_paciente,id_especialista) VALUES (%s,%s,%s) ON CONFLICT (id_diario,id_especialista) WHERE revocada_en IS NULL DO NOTHING', (entry_id,owner,specialist_id))
        else:
            conn.execute('UPDATE public.diario_permiso SET revocada_en=now() WHERE id_diario=%s AND id_paciente=%s AND id_especialista=%s AND revocada_en IS NULL', (entry_id,owner,specialist_id))
    return permissions(entry_id, owner)


SHARED_DIARY_SCOPE = ''' FROM public.diario d JOIN public.diario_permiso p USING(id_diario,id_paciente)
                         JOIN public.diario_asignacion a USING(id_paciente,id_especialista)
                         '''
SHARED_DIARY_PERMISSION = ' WHERE p.id_especialista=%s AND p.revocada_en IS NULL AND a.activa'


def shared_summary_entries(patient_id, specialist, start, end, limit, max_chars):
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        return conn.execute(
            '''SELECT (d.fecha_hora AT TIME ZONE 'America/Mazatlan')::date AS fecha,
                      left(entry.texto, %s) AS texto,
                      (length(entry.texto) > %s OR coalesce(length(d.alimentos), 0) > 260
                       OR coalesce(length(d.otro_estado_emocional), 0) > 100
                       OR coalesce(length(d.pensamientos_post_comida), 0) > 260) AS recortada'''
            + SHARED_DIARY_SCOPE + '''
                CROSS JOIN LATERAL (SELECT concat_ws(chr(10),
                    'Momento: ' || d.tipo_toma,
                    'Alimentos: ' || left(d.alimentos, 260),
                    'Hambre: ' || d.hambre_inicial || '/10, tipo: ' || d.tipo_hambre,
                    'Emociones: ' || coalesce(nullif(array_to_string(d.emociones, ', '), ''), d.estado_emocional),
                    'Otra emoción: ' || nullif(left(d.otro_estado_emocional, 100), ''),
                    'Saciedad: ' || d.saciedad_final || '/10',
                    'Reflexión: ' || left(d.pensamientos_post_comida, 260)
                ) AS texto) entry
                ''' + SHARED_DIARY_PERMISSION
            + ''' AND d.id_paciente=%s
                  AND d.fecha_hora >= (%s::date::timestamp AT TIME ZONE 'America/Mazatlan')
                  AND d.fecha_hora < ((%s::date + 1)::timestamp AT TIME ZONE 'America/Mazatlan')
                ORDER BY d.fecha_hora DESC, d.id_diario DESC LIMIT %s''',
            (max_chars, max_chars, specialist, patient_id, start, end, limit),
        ).fetchall()


@router.get('/especialista/diario')
def shared_entries(specialist=Depends(professional), limit: int = Query(50,ge=1,le=100), offset: int = Query(0,ge=0),
                   paciente: int | None = Query(default=None,gt=0), desde: datetime | None = None, hasta: datetime | None = None, momento: str | None = None):
    validate_filters(desde,hasta,momento)
    params = [specialist]
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        query = SHARED_DIARY_SCOPE + SHARED_DIARY_PERMISSION
        for condition,value in (('d.id_paciente=%s',paciente),('d.fecha_hora >= %s',desde),('d.fecha_hora < %s',hasta),('d.tipo_toma=%s',momento)):
            if value is not None:
                query += ' AND ' + condition
                params.append(value)
        total = conn.execute('SELECT count(*) AS n' + query, params).fetchone()['n']
        rows = conn.execute('SELECT d.*' + query + ' ORDER BY d.fecha_hora DESC,d.id_diario DESC LIMIT %s OFFSET %s', [*params,limit,offset]).fetchall()
    with database(os.getenv('PATIENTS_DB_NAME', 'patients_db')) as conn:
        names = {row['id_paciente']:row['nombre'] for row in conn.execute('SELECT id_paciente,nombre FROM public.paciente WHERE id_paciente=ANY(%s)', ([row['id_paciente'] for row in rows],)).fetchall()}
    return {'entradas':[{**public(row),'pacienteNombre':names.get(row['id_paciente'],'Paciente'),'compartida':True} for row in rows], 'total':total}


@router.get('/especialista/diario/{entry_id}')
def shared_detail(entry_id: int, specialist=Depends(professional), paciente: int | None = Query(default=None,gt=0)):
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        row = conn.execute('SELECT d.*' + SHARED_DIARY_SCOPE + SHARED_DIARY_PERMISSION + ' AND d.id_diario=%s', (specialist,entry_id)).fetchone()
    if row is None or (paciente is not None and row['id_paciente'] != paciente):
        raise HTTPException(404, 'El registro no está disponible para tu cuenta.')
    return {**public(row),'compartida':True}
