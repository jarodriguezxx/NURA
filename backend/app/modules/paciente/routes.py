"""Persistent patient records with optional per-nutritionist access."""
import os
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from psycopg import sql
from app.modules.autenticacion.database import connection as auth_connection
from app.modules.autenticacion.service import _telefono_opcional
from app.modules.diario.routes import database
from app.modules.diario.sharing import professional, no_store, shared_summary_entries
from .access import require_patient, assigned_users, enabled
from app.modules.paciente.summary import MAX_NOTES, NOTE_CHARS, generate_summary, redact_note, summary_enabled, summary_provider

router = APIRouter(prefix='/pacientes', tags=['Pacientes y expedientes'], dependencies=[Depends(no_store)])


def patients_db():
    return database(os.getenv('PATIENTS_DB_NAME','patients_db'), 'No se pudo consultar el expediente. Revisa PostgreSQL y las migraciones de pacientes.')


def account(user_id):
    with auth_connection() as conn:
        row = conn.execute("SELECT id_usuario,nombre,correo,telefono FROM public.usuario WHERE id_usuario=%s AND lower(trim(tipo))='paciente'", (user_id,)).fetchone()
    if row is None:
        raise HTTPException(404, 'No se encontró la paciente.')
    return row


def patient_record(user_id, specialist):
    require_patient(user_id, specialist)
    user = account(user_id)
    with patients_db() as conn:
        conn.execute('SELECT pg_advisory_xact_lock(71482,%s)', (user_id,))
        row = conn.execute('SELECT * FROM public.paciente WHERE id_usuario=%s', (user_id,)).fetchone()
        if row is None:
            row = conn.execute('INSERT INTO public.paciente(id_usuario,nombre,correo,telefono) VALUES (%s,%s,%s,%s) RETURNING *', (user_id,user['nombre'],user['correo'],user['telefono'])).fetchone()
    name = row.pop('nombre_expediente', None) or user['nombre']
    phone = row.pop('telefono_expediente', None)
    if phone is None:
        phone = user['telefono'] if user['telefono'] is not None else row['telefono']
    return {**row, 'nombre': name, 'correo': user['correo'], 'telefono': phone}


def schedule_db_name():
    return os.getenv('SCHEDULE_DB_NAME', 'schedule_db')


def appointments(patient_ids, specialist):
    if not patient_ids:
        return []
    with auth_connection() as conn:
        profile_id = conn.execute('SELECT id_especialista FROM public.especialistas WHERE id_usuario=%s', (specialist,)).fetchone()['id_especialista']
    with database(schedule_db_name(), 'No se pudo consultar la agenda. Revisa PostgreSQL y la configuración de agenda.') as conn:
        columns = {row['column_name'] for row in conn.execute("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='cita'").fetchall()}
        if 'fecha_inicio' in columns:
            return conn.execute('SELECT id_cita,id_paciente,fecha_inicio,fecha_fin,estado,modalidad FROM public.cita WHERE id_paciente=ANY(%s) AND id_especialista=%s ORDER BY fecha_inicio DESC,id_cita DESC', (patient_ids,profile_id)).fetchall()
        if 'fecha_cita' not in columns:
            raise HTTPException(503, 'La agenda no tiene un esquema de citas compatible.')
        if enabled():
            raise HTTPException(503, 'La agenda anterior no permite separar citas por nutrióloga.')
        rows = conn.execute("SELECT id_cita,id_paciente,fecha_cita AS fecha_inicio, NULL::timestamptz AS fecha_fin, 'registrada' AS estado, NULL::text AS modalidad FROM public.cita WHERE id_paciente=ANY(%s) ORDER BY fecha_cita DESC,id_cita DESC", (patient_ids,)).fetchall()
        # The legacy boolean does not distinguish the new appointment states.
        consultations = conn.execute('SELECT id_cita,fecha_consulta FROM public.consulta WHERE id_paciente=ANY(%s) ORDER BY fecha_consulta', (patient_ids,)).fetchall()
        dates = {row['id_cita']:row['fecha_consulta'] for row in consultations if row['id_cita'] is not None}
        for row in rows:
            day = dates.get(row['id_cita'])
            row['consulta_registrada'] = day
        return rows


def schedule_summary(rows):
    now = datetime.now(timezone.utc)
    upcoming = [row for row in rows if row['fecha_inicio'] >= now and row['estado'] in ('confirmada','pendiente','registrada')]
    previous = [(row['fecha_inicio'],row['fecha_inicio']) for row in rows if row['fecha_inicio'] <= now and row['estado']=='completada']
    previous.extend((datetime.combine(row['consulta_registrada'],time.min,tzinfo=timezone.utc),row['consulta_registrada']) for row in rows if row.get('consulta_registrada') and row['consulta_registrada'] <= now.date())
    next_visit = min(upcoming,key=lambda row: row['fecha_inicio']) if upcoming else None
    return {'proxima_cita':next_visit, 'ultima_consulta':max(previous,key=lambda value: value[0])[1] if previous else None}


@router.get('')
def listing(q: str = Query('',max_length=254), orden: Literal['proxima','ultima','nombre']='proxima',
            limit: int = Query(50,ge=1,le=100), offset: int = Query(0,ge=0), specialist=Depends(professional)):
    permitted = assigned_users(specialist)
    scope = '' if permitted is None else ' AND id_usuario=ANY(%s)'
    params = (q.strip(), q.strip()) if permitted is None else (q.strip(), q.strip(), permitted)
    with auth_connection() as conn:
        users = conn.execute("SELECT id_usuario,nombre,correo FROM public.usuario WHERE lower(trim(tipo))='paciente' AND (strpos(lower(nombre),lower(%s))>0 OR strpos(lower(correo),lower(%s))>0)"+scope+' ORDER BY lower(nombre),id_usuario', params).fetchall()
    with patients_db() as conn:
        owners = {row['id_usuario']:row for row in conn.execute('SELECT id_usuario,id_paciente,id_expediente FROM public.paciente WHERE id_usuario=ANY(%s)', ([user['id_usuario'] for user in users],)).fetchall()}
    warning = ''
    try:
        visits = appointments([row['id_paciente'] for row in owners.values()],specialist)
    except HTTPException as error:
        if error.status_code != 503:
            raise
        visits = []; warning = error.detail
    grouped = {}
    for visit in visits:
        grouped.setdefault(visit['id_paciente'],[]).append(visit)
    result = []
    for user in users:
        owner = owners.get(user['id_usuario'],{})
        result.append({'id':user['id_usuario'],'nombre':user['nombre'],'correo':user['correo'],
                       'id_paciente':owner.get('id_paciente'),'id_expediente':owner.get('id_expediente'),
                       **schedule_summary(grouped.get(owner.get('id_paciente'),[]))})
    if orden=='proxima':
        result.sort(key=lambda row: (row['proxima_cita'] is None,row['proxima_cita']['fecha_inicio'] if row['proxima_cita'] else datetime.max.replace(tzinfo=timezone.utc),row['nombre'].casefold(),row['id']))
    elif orden=='ultima':
        result.sort(key=lambda row: row['ultima_consulta'].isoformat() if row['ultima_consulta'] else '',reverse=True)
    return {'pacientes':result[offset:offset+limit],'total':len(result),'aviso_agenda':warning}


@router.get('/{user_id}')
def detail(user_id: int, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    with patients_db() as conn:
        record = conn.execute(
            '''SELECT id_expediente, motivo_consulta, antecedentes, objetivo, alergias, habitos,
                      peso, estatura, creado_en, actualizado_en, version
               FROM public.expediente WHERE id_expediente=%s''',
            (patient['id_expediente'],),
        ).fetchone()
        measurements = conn.execute(
            '''SELECT id_medicion, fecha, peso, estatura, cintura, cadera, ombligo, brazo,
                      pecho, grasa_corporal, grasa_visceral, edad_metabolica
               FROM public.expediente_medicion WHERE id_expediente=%s
               ORDER BY fecha DESC, id_medicion DESC''',
            (patient['id_expediente'],),
        ).fetchall() if record else []
    return {'paciente': patient, 'expediente': record, 'mediciones': measurements, 'resumen_ia_activo': summary_enabled(),
            'resumen_ia_proveedor': summary_provider()}


class GeneralDetails(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    nombre: str | None = Field(default=None, min_length=2, max_length=120)
    telefono: str | None = Field(default=None, max_length=20)
    fecha_nacimiento: date | None = None

    @field_validator('fecha_nacimiento')
    @classmethod
    def validate_birth_date(cls, value):
        if value is not None and value > date.today():
            raise ValueError('La fecha de nacimiento no puede estar en el futuro.')
        return value


@router.post('/{user_id}/datos-generales')
def save_general_details(user_id: int, data: GeneralDetails, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    changes = data.model_dump(exclude_unset=True)
    columns = {'nombre': 'nombre_expediente', 'telefono': 'telefono_expediente',
               'fecha_nacimiento': 'fecha_nacimiento'}
    if changes.get('telefono') is not None:
        changes['telefono'] = _telefono_opcional(changes['telefono']) or ''
    if changes:
        assignments = sql.SQL(', ').join(
            sql.SQL('{} = %s').format(sql.Identifier(columns[field])) for field in changes
        )
        with patients_db() as conn:
            conn.execute(sql.SQL('UPDATE public.paciente SET {} WHERE id_paciente = %s').format(assignments),
                         (*changes.values(), patient['id_paciente']))
    return patient_record(user_id, specialist)


PositiveMeasurement = Annotated[Decimal, Field(gt=0, max_digits=5, decimal_places=2)]


class MeasurementInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    fecha: date
    peso: PositiveMeasurement | None = None
    estatura: PositiveMeasurement | None = None
    cintura: PositiveMeasurement | None = None
    cadera: PositiveMeasurement | None = None
    ombligo: PositiveMeasurement | None = None
    brazo: PositiveMeasurement | None = None
    pecho: PositiveMeasurement | None = None
    grasa_corporal: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    grasa_visceral: Decimal | None = Field(default=None, ge=0, max_digits=5, decimal_places=2)
    edad_metabolica: int | None = Field(default=None, ge=1, le=150)

    @field_validator('fecha')
    @classmethod
    def validate_date(cls, value):
        if value > date.today():
            raise ValueError('La fecha de medición no puede estar en el futuro.')
        return value

    @model_validator(mode='after')
    def require_measurement(self):
        if not self.model_dump(exclude={'fecha'}, exclude_none=True):
            raise ValueError('Ingresa al menos una medición.')
        return self


class RecordInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    motivo_consulta: str = Field(default='', max_length=4000)
    antecedentes: str = Field(default='', max_length=10000)
    objetivo: str | None = Field(default=None, max_length=4000)
    alergias: str | None = Field(default=None, max_length=4000)
    habitos: str | None = Field(default=None, max_length=4000)
    medicion: MeasurementInput | None = None


class RecordEdit(RecordInput):
    version: int = Field(gt=0,strict=True)


def add_measurement(conn, record_id, measurement):
    if measurement is None:
        return
    values = {**measurement.model_dump(), 'id_expediente': record_id}
    conn.execute(
        '''INSERT INTO public.expediente_medicion
               (id_expediente, fecha, peso, estatura, cintura, cadera, ombligo, brazo,
                pecho, grasa_corporal, grasa_visceral, edad_metabolica)
           VALUES (%(id_expediente)s, %(fecha)s, %(peso)s, %(estatura)s, %(cintura)s,
                   %(cadera)s, %(ombligo)s, %(brazo)s, %(pecho)s, %(grasa_corporal)s,
                   %(grasa_visceral)s, %(edad_metabolica)s)''',
        values,
    )


@router.post('/{user_id}/expediente')
def create(user_id: int, data: RecordInput, response: Response, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    with patients_db() as conn:
        owner = conn.execute('SELECT id_expediente FROM public.paciente WHERE id_paciente=%s FOR UPDATE', (patient['id_paciente'],)).fetchone()
        if owner['id_expediente'] is None:
            row = conn.execute(
                '''INSERT INTO public.expediente(motivo_consulta, antecedentes, objetivo, alergias, habitos)
                   VALUES (%s,%s,%s,%s,%s) RETURNING id_expediente''',
                (data.motivo_consulta, data.antecedentes, data.objetivo or '', data.alergias or '', data.habitos or ''),
            ).fetchone()
            conn.execute('UPDATE public.paciente SET id_expediente=%s WHERE id_paciente=%s', (row['id_expediente'],patient['id_paciente']))
            add_measurement(conn, row['id_expediente'], data.medicion)
            response.status_code = 201
    return {**detail(user_id,specialist), 'ya_existia': response.status_code != 201}


@router.post('/{user_id}/expediente/editar')
def update(user_id: int, data: RecordEdit, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    if patient['id_expediente'] is None:
        raise HTTPException(404, 'La paciente todavía no tiene expediente.')
    with patients_db() as conn:
        row = conn.execute(
            '''UPDATE public.expediente
               SET motivo_consulta=%s, antecedentes=%s, objetivo=coalesce(%s, objetivo),
                   alergias=coalesce(%s, alergias), habitos=coalesce(%s, habitos),
                   version=version+1, actualizado_en=now()
               WHERE id_expediente=%s AND version=%s RETURNING id_expediente''',
            (data.motivo_consulta, data.antecedentes, data.objetivo, data.alergias,
             data.habitos, patient['id_expediente'], data.version),
        ).fetchone()
        if row is None:
            raise HTTPException(409, 'El expediente cambió en otra sesión. Vuelve a consultarlo antes de guardar.')
        add_measurement(conn, row['id_expediente'], data.medicion)
    return detail(user_id,specialist)


@router.get('/{user_id}/consultas')
def consultations(user_id: int, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    return {'citas':appointments([patient['id_paciente']],specialist)}


class NoteInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    texto: str = Field(min_length=1,max_length=5000)
    id_cita: int | None = Field(default=None,gt=0)
    solicitud: UUID

    @field_validator('texto',mode='before')
    @classmethod
    def trim(cls,value):
        return value.strip() if isinstance(value,str) else value


@router.get('/{user_id}/notas')
def notes(user_id: int, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
          id_cita: int | None = Query(None, gt=0), independientes: bool = False,
          specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    scope = sql.SQL(' FROM public.expediente_nota WHERE id_expediente=%s AND eliminada_en IS NULL')
    params = (patient['id_expediente'],)
    if id_cita is not None:
        scope += sql.SQL(" AND id_cita=%s AND COALESCE(agenda_origen,'schedule_db')=%s")
        params += (id_cita, schedule_db_name())
    elif independientes:
        scope += sql.SQL(" AND (id_cita IS NULL OR COALESCE(agenda_origen,'schedule_db')<>%s)")
        params += (schedule_db_name(),)
    with patients_db() as conn:
        total = conn.execute(sql.SQL('SELECT count(*) AS n') + scope, params).fetchone()['n']
        rows = conn.execute(
            sql.SQL('SELECT id_nota,texto,autor_nombre,id_cita,creada_en,(id_autor=%s) AS puede_eliminar') + scope
            + sql.SQL(' ORDER BY creada_en DESC,id_nota DESC LIMIT %s OFFSET %s'),
            (specialist, *params, limit, offset),
        ).fetchall()
    return {'notas': rows, 'total': total}


SummarySource = Literal['seguimientos', 'diario']


class SummaryPeriod(BaseModel):
    model_config = ConfigDict(extra='forbid')
    desde: date
    hasta: date
    fuentes: set[SummarySource] = Field(default_factory=lambda: {'seguimientos'}, min_length=1)
    enfoque: Literal['general', 'habitos', 'acuerdos'] = 'general'
    indicaciones: str = Field(default='', max_length=250)

    @model_validator(mode='after')
    def validate_period(self):
        if self.hasta < self.desde or (self.hasta - self.desde).days > 365:
            raise ValueError('Selecciona un periodo válido de hasta un año.')
        return self


def summary_follow_ups(record_id, period, limit):
    with patients_db() as conn:
        return conn.execute(
            '''SELECT (creada_en AT TIME ZONE 'America/Mazatlan')::date AS fecha,
                      left(texto, %s) AS texto, length(texto) > %s AS recortada
               FROM public.expediente_nota
               WHERE id_expediente=%s AND id_cita IS NOT NULL AND eliminada_en IS NULL
                 AND starts_with(texto, %s)
                 AND creada_en >= (%s::date::timestamp AT TIME ZONE 'America/Mazatlan')
                 AND creada_en < ((%s::date + 1)::timestamp AT TIME ZONE 'America/Mazatlan')
               ORDER BY creada_en DESC, id_nota DESC LIMIT %s''',
            (NOTE_CHARS, NOTE_CHARS, record_id, 'Seguimiento de consulta\n\n',
             period.desde, period.hasta, limit),
        ).fetchall()


@router.post('/{user_id}/resumen-ia')
def draft_summary(user_id: int, period: SummaryPeriod, specialist=Depends(professional)):
    require_patient(user_id, specialist)
    if not summary_enabled():
        raise HTTPException(503, 'El resumen con IA no está disponible por el momento. Solicita revisar su configuración.')
    patient = patient_record(user_id, specialist)
    if patient['id_expediente'] is None:
        raise HTTPException(404, 'Crea el expediente antes de generar un resumen.')
    limit = MAX_NOTES // len(period.fuentes)
    groups = {}
    if 'seguimientos' in period.fuentes:
        groups['seguimientos'] = summary_follow_ups(patient['id_expediente'], period, limit + 1)
    if 'diario' in period.fuentes:
        groups['diario'] = shared_summary_entries(
            patient['id_paciente'], period.desde, period.hasta, limit + 1, NOTE_CHARS,
        )
    if not any(groups.values()):
        raise HTTPException(422, 'No hay seguimientos o entradas compartidas para las fuentes y fechas elegidas.')
    names = (patient['nombre'], account(user_id)['nombre'])
    sources = []
    limited = False
    for kind, rows in groups.items():
        selected = rows[:limit]
        limited |= len(rows) > limit or any(row['recortada'] for row in selected)
        sources.extend({'tipo': kind, 'fecha': row['fecha'].isoformat(), 'texto': redact_note(row['texto'], names)}
                       for row in reversed(selected))
    sources.sort(key=lambda source: source['fecha'])
    draft = redact_note(generate_summary(sources, period.enfoque, redact_note(period.indicaciones.strip(), names)), names)
    return {'borrador': draft, 'fechas': [source['fecha'] for source in sources], 'limitado': limited,
            'fuentes': {kind: [source['fecha'] for source in sources if source['tipo'] == kind]
                        for kind in groups}}


@router.post('/{user_id}/notas',status_code=201)
def add_note(user_id: int, data: NoteInput, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    if patient['id_expediente'] is None:
        raise HTTPException(409, 'Crea el expediente antes de agregar notas.')
    if data.id_cita is not None and not any(row['id_cita']==data.id_cita for row in appointments([patient['id_paciente']],specialist)):
        raise HTTPException(422, 'La cita no pertenece a esta paciente y nutrióloga.')
    agenda_origen = schedule_db_name() if data.id_cita is not None else None
    with auth_connection() as conn:
        author = conn.execute('SELECT nombre FROM public.usuario WHERE id_usuario=%s', (specialist,)).fetchone()['nombre']
    with patients_db() as conn:
        row = conn.execute('INSERT INTO public.expediente_nota(id_expediente,id_autor,autor_nombre,id_cita,agenda_origen,texto,solicitud) VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(id_expediente,solicitud) DO NOTHING RETURNING id_nota,texto,autor_nombre,id_cita,creada_en,id_autor', (patient['id_expediente'],specialist,author,data.id_cita,agenda_origen,data.texto,data.solicitud)).fetchone()
        if row is None:
            row = conn.execute('SELECT id_nota,texto,autor_nombre,id_cita,creada_en,agenda_origen,id_autor,eliminada_en FROM public.expediente_nota WHERE id_expediente=%s AND solicitud=%s', (patient['id_expediente'],data.solicitud)).fetchone()
            if row.pop('eliminada_en') is not None:
                raise HTTPException(409, 'Esta nota fue borrada. Crea una nueva nota para registrar otro contenido.')
            existing_origin = row.pop('agenda_origen')
            if row['id_cita'] is not None and existing_origin is None:
                existing_origin = 'schedule_db'
            if row['texto'] != data.texto or row['id_cita'] != data.id_cita or existing_origin != agenda_origen:
                raise HTTPException(409, 'Esta nota ya se guardó con otro contenido. Consulta las notas antes de iniciar una nueva.')
    row['puede_eliminar'] = row.pop('id_autor') == specialist
    return row


@router.delete('/{user_id}/notas/{note_id}')
def delete_note(user_id: int, note_id: int, specialist=Depends(professional)):
    patient = patient_record(user_id, specialist)
    with patients_db() as conn:
        row = conn.execute("""UPDATE public.expediente_nota
            SET eliminada_en=coalesce(eliminada_en,statement_timestamp())
            WHERE id_nota=%s AND id_expediente=%s AND id_autor=%s
            RETURNING id_nota""",(note_id,patient['id_expediente'],specialist)).fetchone()
    if row is None:
        raise HTTPException(404, 'La nota no existe o no puedes borrarla.')
    return {'id_nota':row['id_nota'],'eliminada':True}
