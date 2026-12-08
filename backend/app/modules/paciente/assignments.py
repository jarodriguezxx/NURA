"""Administrator-only initial assignment; no implicit transfers."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from app.modules.autenticacion.database import connection
from app.modules.autenticacion.service import authenticated_admin_id, security, _rol_por_tipo
from .access import enabled

router = APIRouter(prefix='/admin/pacientes', tags=['Asignación de pacientes'])


def admin(credentials=Depends(security)):
    identity = authenticated_admin_id(credentials)
    if not enabled():
        raise HTTPException(404, 'La asignación de pacientes no está habilitada en este entorno.')
    return identity


class Assignment(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id_nutriologa: int = Field(gt=0, strict=True)


@router.get('')
def listing(q: str = Query('', max_length=120), offset: int = Query(0, ge=0), _admin=Depends(admin)):
    with connection() as conn:
        where = "lower(trim(p.tipo))='paciente' AND (strpos(lower(p.nombre),lower(%s))>0 OR strpos(lower(p.correo),lower(%s))>0)"
        total = conn.execute('SELECT count(*) AS n FROM public.usuario p WHERE '+where, (q.strip(), q.strip())).fetchone()['n']
        rows = conn.execute('SELECT p.id_usuario,p.nombre,p.correo,a.id_nutriologa_usuario AS id_nutriologa,n.nombre AS nutriologa FROM public.usuario p LEFT JOIN public.paciente_nutriologa a ON a.id_paciente_usuario=p.id_usuario LEFT JOIN public.usuario n ON n.id_usuario=a.id_nutriologa_usuario WHERE '+where+' ORDER BY lower(p.nombre),p.id_usuario LIMIT 50 OFFSET %s', (q.strip(), q.strip(), offset)).fetchall()
        people = conn.execute("SELECT u.id_usuario,u.nombre FROM public.usuario u JOIN public.especialistas e USING(id_usuario) WHERE e.estado AND lower(trim(u.tipo)) IN ('nutrióloga','nutriologa','nutriólogo','nutriologo','nutricionista') ORDER BY u.nombre,u.id_usuario").fetchall()
    return {'pacientes': rows, 'total': total, 'nutriologas': people}


@router.put('/{user_id}/nutriologa')
def assign(user_id: int, data: Assignment, actor=Depends(admin)):
    with connection() as conn:
        patient = conn.execute('SELECT tipo FROM public.usuario WHERE id_usuario=%s FOR UPDATE', (user_id,)).fetchone()
        if not patient or str(patient['tipo']).strip().lower() != 'paciente':
            raise HTTPException(404, 'No se encontró la paciente.')
        specialist = conn.execute('SELECT u.tipo,e.estado FROM public.usuario u JOIN public.especialistas e USING(id_usuario) WHERE u.id_usuario=%s FOR SHARE OF u,e', (data.id_nutriologa,)).fetchone()
        if not specialist or not specialist['estado'] or _rol_por_tipo(specialist['tipo']) != 'Nutrióloga':
            raise HTTPException(422, 'Elige una nutrióloga activa.')
        previous = conn.execute('SELECT id_nutriologa_usuario FROM public.paciente_nutriologa WHERE id_paciente_usuario=%s', (user_id,)).fetchone()
        if previous and previous['id_nutriologa_usuario'] != data.id_nutriologa:
            raise HTTPException(409, 'La paciente ya tiene una nutrióloga asignada. Su expediente no se transfiere automáticamente.')
        conn.execute('INSERT INTO public.paciente_nutriologa(id_paciente_usuario,id_nutriologa_usuario,asignada_por) VALUES (%s,%s,%s) ON CONFLICT(id_paciente_usuario) DO NOTHING', (user_id, data.id_nutriologa, actor))
    return {'asignada': True, 'id_paciente': user_id, 'id_nutriologa': data.id_nutriologa}
