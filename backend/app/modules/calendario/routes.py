"""Revocable, read-only personal calendar subscriptions. Never OAuth/session tokens."""
import hashlib
import hmac
import os
import re
from datetime import timezone
from uuid import uuid4
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Response
from app.modules.autenticacion.database import connection
from app.modules.autenticacion.service import SECRET_KEY, authenticated_user_id, security, _demo_mode
from app.modules.diario.routes import database

router = APIRouter(tags=['Calendario personal'])
HEADERS = {'Cache-Control': 'private, no-store, max-age=0',
           'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer'}


def patient_account(credentials=Depends(security)):
    user_id = authenticated_user_id(credentials)
    if _demo_mode():
        raise HTTPException(503, 'El calendario requiere una cuenta real de NURA.')
    with connection() as conn:
        row = conn.execute('SELECT tipo FROM public.usuario WHERE id_usuario=%s', (user_id,)).fetchone()
    if row is None:
        raise HTTPException(401, 'La sesión ya no está disponible.')
    if row['tipo'].strip().lower() != 'paciente':
        raise HTTPException(403, 'El calendario personal es exclusivo de la cuenta paciente.')
    return user_id


def signed_token(nonce):
    value = nonce.hex
    signature = hmac.new(SECRET_KEY.encode(), ('nura-calendar:v1:' + value).encode(), hashlib.sha256).hexdigest()
    return value + '.' + signature


def api_origin():
    value = os.getenv('NURA_CALENDARIO_API_URL', 'http://localhost:8000').strip().rstrip('/')
    parsed = urlsplit(value)
    if (parsed.scheme not in ('http', 'https') or not parsed.netloc or parsed.query or parsed.fragment
            or parsed.username or parsed.password
            or (parsed.scheme == 'http' and parsed.hostname not in ('localhost', '127.0.0.1'))):
        raise HTTPException(503, 'La dirección pública del calendario necesita configuración.')
    return value


def config(row):
    active = bool(row and row['activo'])
    return {'activo': active, 'url': api_origin() + '/calendario/suscripcion/' + signed_token(row['nonce']) + '.ics' if active else None}


@router.get('/perfil/calendario')
def status(response: Response, user_id=Depends(patient_account)):
    response.headers.update(HEADERS)
    with connection() as conn:
        row = conn.execute('SELECT nonce,activo FROM public.calendario_suscripcion WHERE id_usuario=%s', (user_id,)).fetchone()
    return config(row)


@router.post('/perfil/calendario')
def activate(response: Response, user_id=Depends(patient_account)):
    response.headers.update(HEADERS)
    api_origin()  # Reject bad configuration before saving anything.
    with connection() as conn:
        row = conn.execute("""INSERT INTO public.calendario_suscripcion(id_usuario,nonce) VALUES(%s,%s)
            ON CONFLICT(id_usuario) DO UPDATE SET activo=true,
              nonce=CASE WHEN calendario_suscripcion.activo THEN calendario_suscripcion.nonce ELSE EXCLUDED.nonce END,
              actualizada_en=statement_timestamp()
            RETURNING nonce,activo""", (user_id,uuid4())).fetchone()
    return config(row)


@router.delete('/perfil/calendario')
def deactivate(response: Response, user_id=Depends(patient_account)):
    response.headers.update(HEADERS)
    with connection() as conn:
        conn.execute('UPDATE public.calendario_suscripcion SET activo=false,nonce=%s,actualizada_en=statement_timestamp() WHERE id_usuario=%s', (uuid4(),user_id))
    return {'activo':False, 'url':None}


def events_for(user_id):
    with database(os.getenv('PATIENTS_DB_NAME','patients_db'), 'No se pudo consultar el calendario.') as conn:
        rows = conn.execute('SELECT id_paciente FROM public.paciente WHERE id_usuario=%s LIMIT 2', (user_id,)).fetchall()
    if len(rows) > 1:
        raise HTTPException(503, 'El vínculo del calendario necesita revisión.')
    if not rows:
        return []
    with database(os.getenv('SCHEDULE_DB_NAME','schedule_db'), 'No se pudo consultar el calendario.') as conn:
        rows = conn.execute("""SELECT c.id_cita,c.fecha_inicio,c.fecha_fin,c.modalidad,c.estado,
              coalesce(a.stamp,c.fecha_creacion) AS stamp,
              coalesce(a.version,0)*2 + CASE WHEN c.estado='cancelada' THEN 1 ELSE 0 END AS version
            FROM public.cita c
            LEFT JOIN LATERAL (SELECT max(id_aviso) AS version,max(creada_en) AS stamp,
              bool_or(tipo IN ('confirmacion','cambio')) AS confirmada
              FROM public.aviso_cita WHERE id_cita=c.id_cita) a ON true
            WHERE c.id_paciente=%s
              AND c.fecha_inicio >= statement_timestamp()-interval '30 days'
              AND c.fecha_inicio <= statement_timestamp()+interval '365 days'
              AND (c.estado IN ('confirmada','completada') OR (c.estado='cancelada' AND a.confirmada))
              AND NOT EXISTS (SELECT 1 FROM public.reagenda_cita r
                WHERE r.id_cita_propuesta=c.id_cita AND r.estado<>'aceptada')
            ORDER BY c.fecha_inicio,c.id_cita LIMIT 1001""", (rows[0]['id_paciente'],)).fetchall()
    if len(rows)>1000:
        raise HTTPException(503, 'El calendario excede el límite de citas. Contacta a soporte.')
    return rows


def escape(value):
    return str(value).replace('\\', '\\\\').replace('\r\n','\n').replace('\r','\n').replace('\n','\\n').replace(';','\\;').replace(',','\\,')


def fold(line):
    lines, current, size = [], '', 0
    for char in line:
        count = len(char.encode('utf-8'))
        if size + count > 75:
            lines.append(current)
            current, size = ' ', 1
        current += char
        size += count
    return '\r\n'.join(lines+[current])


def utc(value):
    return value.astimezone(timezone.utc).strftime('%Y%m%dT%H%M%SZ')


def calendar(user_id, rows):
    site = os.getenv('NURA_RECORDATORIOS_URL','http://localhost:5173').rstrip('/')
    # Never put identity, notes, price, address or Meet credentials in the feed.
    lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//NURA//Calendario personal//ES',
             'CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:NURA - Mis citas','X-PUBLISHED-TTL:PT1H']
    for row in rows:
        uid = hmac.new(SECRET_KEY.encode(), f"nura-calendar-event:v1:{user_id}:{row['id_cita']}".encode(), hashlib.sha256).hexdigest()
        description = 'Consulta los detalles de tu cita en NURA.'
        mode = 'En línea' if row['modalidad']=='virtual' else 'Presencial'
        lines.extend(['BEGIN:VEVENT','UID:'+uid+'@nura',
            'DTSTAMP:'+utc(row['stamp']), 'DTSTART:'+utc(row['fecha_inicio']), 'DTEND:'+utc(row['fecha_fin']),
            'SEQUENCE:'+str(row['version']), 'SUMMARY:Cita en NURA',
            'DESCRIPTION:'+escape(mode+'. '+description),
            'URL:'+escape(site+'/?cita='+str(row['id_cita'])),
            'STATUS:'+('CANCELLED' if row['estado']=='cancelada' else 'CONFIRMED'), 'END:VEVENT'])
    return ('\r\n'.join(fold(line) for line in lines+['END:VCALENDAR'])+'\r\n').encode('utf-8')


@router.get('/calendario/suscripcion/{token}.ics')
def feed(token: str):
    # MAC first: malformed/forged tokens never query a database or expose account IDs.
    from uuid import UUID
    if not re.fullmatch(r'[0-9a-f]{32}\.[0-9a-f]{64}', token):
        raise HTTPException(404, 'El enlace de calendario no está disponible.', headers=HEADERS)
    nonce = UUID(hex=token[:32])
    if not hmac.compare_digest(token, signed_token(nonce)):
        raise HTTPException(404, 'El enlace de calendario no está disponible.', headers=HEADERS)
    with connection() as conn:
        row = conn.execute("""SELECT s.id_usuario FROM public.calendario_suscripcion s
            JOIN public.usuario u USING(id_usuario)
            WHERE s.nonce=%s AND s.activo AND lower(trim(u.tipo))='paciente'
            FOR SHARE OF s""", (nonce,)).fetchone()
        if row is None:
            raise HTTPException(404, 'El enlace de calendario no está disponible.', headers=HEADERS)
        content = calendar(row['id_usuario'], events_for(row['id_usuario']))
    return Response(content, media_type='text/calendar; charset=utf-8', headers={**HEADERS,'Content-Disposition':'inline; filename="nura.ics"'})
