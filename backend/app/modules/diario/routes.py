"""Private patient diary on the existing PostgreSQL databases."""
import os
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from app.modules.autenticacion.database import connection as auth_connection
from app.modules.autenticacion.service import authenticated_user_id, security, _demo_mode

router = APIRouter(prefix='/diario', tags=['Diario'])
MOMENTOS = ('Desayuno', 'Media mañana / Colación', 'Comida / Almuerzo', 'Merienda / Tarde', 'Cena', 'Picoteo no planificado / Entre horas')
EMOCIONES = ('Tranquila / En calma', 'Estrés / Ansiedad', 'Cansancio / Agotamiento', 'Aburrimiento', 'Tristeza / Soledad', 'Enojo / Frustración', 'Culpa', 'Celebración / Alegría', 'Otro')


class Entry(BaseModel):
    model_config = ConfigDict(extra='forbid')
    fecha: datetime
    momento: str
    lugar: str = Field(default='', max_length=255)
    comida: str = Field(min_length=1, max_length=5000)
    hambre: int = Field(ge=0, le=10, strict=True)
    tipoHambre: Literal['Fisiológica', 'Emocional', 'Visual / Social']
    emociones: list[str] = Field(max_length=9)
    otraEmocion: str = Field(default='', max_length=255)
    atencion: int = Field(ge=1, le=5, strict=True)
    satisfaccion: int = Field(ge=0, le=10, strict=True)
    pensamientos: str = Field(default='', max_length=5000)
    culpa: int = Field(ge=0, le=5, strict=True)
    visibilidad: Literal['privada'] = 'privada'

    @field_validator('lugar', 'comida', 'pensamientos', 'otraEmocion', mode='before')
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('momento')
    @classmethod
    def moment(cls, value):
        if value not in MOMENTOS:
            raise ValueError('Elige un momento del día válido.')
        return value

    @field_validator('fecha')
    @classmethod
    def date(cls, value):
        if value.tzinfo is None:
            raise ValueError('La fecha debe incluir su zona horaria.')
        if value > datetime.now(timezone.utc) + timedelta(minutes=1):
            raise ValueError('No puedes registrar un momento futuro.')
        return value

    @field_validator('emociones')
    @classmethod
    def emotions(cls, values):
        if any(v not in EMOCIONES for v in values):
            raise ValueError('Selecciona emociones válidas.')
        return list(dict.fromkeys(values))

    @model_validator(mode='after')
    def other(self):
        if 'Otro' in self.emociones and not self.otraEmocion:
            raise ValueError('Describe la otra emoción que seleccionaste.')
        if 'Otro' not in self.emociones:
            self.otraEmocion = ''
        return self


class CreateEntry(Entry):
    solicitud: UUID


@contextmanager
def database(name, error_message='No se pudo acceder al diario. Revisa PostgreSQL y las migraciones del diario.'):
    try:
        with psycopg.connect(host=os.getenv('DB_HOST', '127.0.0.1'), port=os.getenv('DB_PORT', '5433'),
                              user=os.getenv('DB_USER', 'admin'), password=os.getenv('DB_PASSWORD', ''),
                              dbname=name, connect_timeout=5, row_factory=dict_row) as conn:
            yield conn
    except (psycopg.OperationalError, psycopg.ProgrammingError):
        raise HTTPException(503, error_message) from None


def patient(credentials=Depends(security)):
    user_id = authenticated_user_id(credentials)
    if _demo_mode():
        raise HTTPException(503, 'El diario requiere una cuenta de paciente en PostgreSQL.')
    with auth_connection() as conn:
        user = conn.execute('SELECT nombre, correo, tipo FROM public.usuario WHERE id_usuario=%s', (user_id,)).fetchone()
    if user is None:
        raise HTTPException(401, 'Sesión inválida o expirada')
    if user['tipo'].strip().lower() != 'paciente':
        raise HTTPException(403, 'Este apartado es exclusivo del paciente propietario del diario.')
    with database(os.getenv('PATIENTS_DB_NAME', 'patients_db')) as conn:
        # Serialize first access for one account, even if multiple requests arrive together.
        conn.execute('SELECT pg_advisory_xact_lock(71482, %s)', (user_id,))
        rows = conn.execute('SELECT id_paciente FROM public.paciente WHERE id_usuario=%s', (user_id,)).fetchall()
        if len(rows) > 1:
            raise HTTPException(409, 'La cuenta tiene más de un perfil de paciente. Solicita revisar su relación antes de usar el diario.')
        if rows:
            return rows[0]['id_paciente']
        return conn.execute('INSERT INTO public.paciente (id_usuario,nombre,correo) VALUES (%s,%s,%s) RETURNING id_paciente',
                            (user_id, user['nombre'], user['correo'])).fetchone()['id_paciente']


def public(row):
    return dict(id=str(row['id_diario']), fecha=row['fecha_hora'].isoformat(), momento=row['tipo_toma'] or '',
                lugar=row['lugar_compania'] or '', comida=row['alimentos'] or '', hambre=row['hambre_inicial'],
                tipoHambre=row['tipo_hambre'], emociones=row['emociones'] or ([row['estado_emocional']] if row['estado_emocional'] else []),
                otraEmocion=row['otro_estado_emocional'] or '', atencion=row['atencion_comer'],
                satisfaccion=row['saciedad_final'], pensamientos=row['pensamientos_post_comida'] or '',
                culpa=row['culpa_post_comida'], visibilidad='privada', compartida=bool(row.get('compartida', False)))


def values(data):
    return (data.fecha, data.momento, data.lugar, data.comida, data.hambre, data.tipoHambre, data.emociones,
            data.otraEmocion, data.atencion, data.satisfaccion, data.pensamientos, data.culpa)


READ_COLUMNS = "d.*, EXISTS (SELECT 1 FROM public.diario_permiso p JOIN public.diario_asignacion a USING (id_paciente,id_especialista) WHERE p.id_diario=d.id_diario AND p.revocada_en IS NULL AND a.activa) AS compartida"

COLUMNS = 'fecha_hora,tipo_toma,lugar_compania,alimentos,hambre_inicial,tipo_hambre,emociones,otro_estado_emocional,atencion_comer,saciedad_final,pensamientos_post_comida,culpa_post_comida'


def validate_filters(desde, hasta, momento):
    if any(value is not None and value.tzinfo is None for value in (desde, hasta)):
        raise HTTPException(422, 'Las fechas deben incluir su zona horaria.')
    if desde is not None and hasta is not None and desde >= hasta:
        raise HTTPException(422, 'La fecha inicial debe ser anterior al final del rango.')
    if momento is not None and momento not in MOMENTOS:
        raise HTTPException(422, 'Elige un momento del día válido.')


@router.get('')
def listing(response: Response, owner=Depends(patient), limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
            desde: datetime | None = None, hasta: datetime | None = None, momento: str | None = None):
    validate_filters(desde, hasta, momento)
    conditions = ['id_paciente=%s']
    params = [owner]
    for column, value in (('fecha_hora >= %s', desde), ('fecha_hora < %s', hasta), ('tipo_toma = %s', momento)):
        if value is not None:
            conditions.append(column)
            params.append(value)
    where = ' AND '.join(conditions)
    response.headers['Cache-Control'] = 'no-store'
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        total = conn.execute('SELECT count(*) AS n FROM public.diario WHERE ' + where, params).fetchone()['n']
        rows = conn.execute('SELECT ' + READ_COLUMNS + ' FROM public.diario d WHERE ' + where + ' ORDER BY fecha_hora DESC,id_diario DESC LIMIT %s OFFSET %s', [*params, limit, offset]).fetchall()
    return {'entradas': [public(row) for row in rows], 'total': total}


@router.get('/{entry_id}')
def detail(entry_id: int, response: Response, owner=Depends(patient)):
    response.headers['Cache-Control'] = 'no-store'
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        row = conn.execute('SELECT ' + READ_COLUMNS + ' FROM public.diario d WHERE d.id_diario=%s AND d.id_paciente=%s', (entry_id, owner)).fetchone()
    if row is None:
        raise HTTPException(404, 'No se encontró el registro.')
    return public(row)


@router.post('', status_code=201)
def create(data: CreateEntry, response: Response, owner=Depends(patient)):
    response.headers['Cache-Control'] = 'no-store'
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        row = conn.execute(f'INSERT INTO public.diario (id_paciente,{COLUMNS},id_solicitud) VALUES (%s,{",".join(["%s"]*12)},%s) ON CONFLICT (id_paciente,id_solicitud) DO NOTHING RETURNING *', (owner, *values(data), data.solicitud)).fetchone()
        if row is None:
            row = conn.execute('SELECT * FROM public.diario WHERE id_paciente=%s AND id_solicitud=%s', (owner, data.solicitud)).fetchone()
    return public(row)


@router.post('/{entry_id}/editar')
def update(entry_id: int, data: Entry, response: Response, owner=Depends(patient)):
    response.headers['Cache-Control'] = 'no-store'
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        assignments = ','.join(column + '=%s' for column in COLUMNS.split(','))
        row = conn.execute(f'UPDATE public.diario SET {assignments} WHERE id_diario=%s AND id_paciente=%s RETURNING *', (*values(data), entry_id, owner)).fetchone()
        if row is not None:
            row = conn.execute('SELECT ' + READ_COLUMNS + ' FROM public.diario d WHERE d.id_diario=%s', (entry_id,)).fetchone()
    if row is None:
        raise HTTPException(404, 'No se encontró el registro.')
    return public(row)


@router.post('/{entry_id}/eliminar')
def delete(entry_id: int, response: Response, owner=Depends(patient)):
    response.headers['Cache-Control'] = 'no-store'
    with database(os.getenv('DIARY_DB_NAME', 'diary_db')) as conn:
        row = conn.execute('DELETE FROM public.diario WHERE id_diario=%s AND id_paciente=%s RETURNING id_diario', (entry_id, owner)).fetchone()
    if row is None:
        raise HTTPException(404, 'No se encontró el registro.')
    return {'eliminado': True}
