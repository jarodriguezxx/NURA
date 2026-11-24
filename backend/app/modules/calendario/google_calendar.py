"""Opt-in Google calendar. Provider requests never log tokens, codes or patient data."""
import base64
import hashlib
import json
import os
import secrets
import time
from datetime import datetime, timezone
from urllib.parse import urlencode, quote, urlsplit
from uuid import uuid4

import requests
from urllib3.exceptions import HTTPError as StreamError
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import HTMLResponse

from app.modules.autenticacion.database import connection
from app.modules.autenticacion.google_service import require_origin
from .routes import HEADERS, api_origin, events_for, patient_account

router = APIRouter(tags=['Google Calendar personal'])
SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
COOKIE = 'nura_calendar_browser'
API = 'https://www.googleapis.com/calendar/v3'


def settings():
    client = os.getenv('GOOGLE_CALENDAR_CLIENT_ID', '').strip()
    secret = os.getenv('GOOGLE_CALENDAR_CLIENT_SECRET', '').strip()
    key = os.getenv('GOOGLE_CALENDAR_TOKEN_KEY', '').strip()
    site = os.getenv('NURA_RECORDATORIOS_URL', 'http://localhost:5173').rstrip('/')
    parsed = urlsplit(site)
    if (not client.endswith('.apps.googleusercontent.com') or not secret or
        parsed.scheme not in ('https', 'http') or not parsed.netloc or parsed.query or parsed.fragment or
        parsed.path not in ('', '/') or parsed.username or parsed.password or
        (parsed.scheme == 'http' and parsed.hostname not in ('localhost', '127.0.0.1'))):
        raise HTTPException(503, 'La conexión con Google Calendar todavía necesita configuración.')
    try:
        cipher = Fernet(key.encode())
    except (ValueError, TypeError):
        raise HTTPException(503, 'La conexión con Google Calendar todavía necesita configuración.') from None
    return client, secret, cipher, api_origin() + '/calendario/google/callback', site


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


class ProviderFailure(Exception):
    def __init__(self, code):
        self.code = code


def provider(method, path, *, token=None, data=None, form=False, accepted=()):
    # All destinations are fixed Google endpoints. No redirects, retries, or provider error bodies in logs.
    url = path if path == 'https://oauth2.googleapis.com/token' else API + path
    try:
        with requests.request(method, url, headers={'Authorization': 'Bearer ' + token} if token else {},
             data=data if form else None, json=None if form else data,
             timeout=(5, 12), allow_redirects=False, stream=True) as response:
            raw = response.raw.read(65537, decode_content=True)
            if len(raw) > 65536:
                raise ProviderFailure('respuesta')
            if response.status_code in accepted:
                return {'status': response.status_code}
            if not 200 <= response.status_code < 300:
                if response.status_code == 400 and path == 'https://oauth2.googleapis.com/token':
                    try:
                        if json.loads(raw).get('error') == 'invalid_grant':
                            raise ProviderFailure('reautorizar')
                    except (ValueError, AttributeError):
                        pass
                raise ProviderFailure('reautorizar' if response.status_code == 401 else 'google')
            result = json.loads(raw) if raw else {}
            if not isinstance(result, dict):
                raise ProviderFailure('respuesta')
            return result
    except (requests.RequestException, StreamError, ValueError, UnicodeError, OSError):
        raise ProviderFailure('conexion') from None


def public_state(row, configured=True):
    return {'configurado': configured, 'conectado': bool(row and row['estado'] == 'conectado'),
            'estado': row['estado'] if row else 'sin_conectar',
            'sincronizado_en': row['sincronizado_en'].isoformat() if row and row['sincronizado_en'] else None,
            'error': row['ultimo_error'] if row else None}


@router.get('/perfil/calendario/google')
def status(response: Response, user=Depends(patient_account)):
    response.headers.update(HEADERS)
    try:
        settings()
    except HTTPException:
        return public_state(None, False)
    with connection() as conn:
        row = conn.execute('SELECT estado,sincronizado_en,ultimo_error FROM calendario_google WHERE id_usuario=%s', (user,)).fetchone()
    return public_state(row)


@router.post('/perfil/calendario/google/conectar')
def start(request: Request, response: Response, user=Depends(patient_account)):
    require_origin(request)
    client, _, cipher, redirect, _ = settings()
    state, browser, verifier = (secrets.token_urlsafe(32) for _ in range(3))
    generation = uuid4()
    with connection() as conn:
        conn.execute('INSERT INTO calendario_google(id_usuario,generacion) VALUES(%s,%s) ON CONFLICT DO NOTHING', (user, generation))
        row = conn.execute('SELECT estado,refresh_cifrado FROM calendario_google WHERE id_usuario=%s FOR UPDATE', (user,)).fetchone()
        if row['estado'] in ('conectado', 'revision'):
            raise HTTPException(409, 'Desconecta primero el calendario actual para cambiar la cuenta.')
        conn.execute("UPDATE calendario_google SET generacion=%s,estado='sin_conectar',ultimo_error=NULL WHERE id_usuario=%s", (generation, user))
        conn.execute('DELETE FROM calendario_google_oauth WHERE id_usuario=%s OR vence_en <= now()', (user,))
        conn.execute("""INSERT INTO calendario_google_oauth VALUES(%s,%s,%s,%s,%s,now()+interval '10 minutes')""",
                     (digest(state), user, digest(browser), cipher.encrypt(verifier.encode()).decode(), generation))
    response.headers.update(HEADERS)
    response.set_cookie(COOKIE, browser, max_age=600, httponly=True, secure=redirect.startswith('https:'), samesite='lax', path='/')
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    return {'url': 'https://accounts.google.com/o/oauth2/v2/auth?' + urlencode({
        'client_id': client, 'redirect_uri': redirect, 'response_type': 'code', 'scope': SCOPE,
        'state': state, 'access_type': 'offline', 'prompt': 'consent select_account',
        'code_challenge': challenge, 'code_challenge_method': 'S256', 'include_granted_scopes': 'false'})}


def result_page(ok):
    text = ('Calendario conectado. Puedes cerrar esta ventana y volver a NURA.' if ok else
            'No se completó la conexión. Cierra esta ventana y consulta el estado en NURA antes de intentarlo otra vez.')
    # No user/provider strings are interpolated; state/code/tokens never reach HTML or browser storage.
    return HTMLResponse('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Calendario NURA</title><body><h1>Calendario NURA</h1><p>' + text + '</p></body></html>',
        headers={**HEADERS, 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'"})


@router.get('/calendario/google/callback')
def callback(request: Request):
    state = request.query_params.get('state', '')
    browser = request.cookies.get(COOKIE, '')
    if not 30 <= len(state) <= 128 or not 30 <= len(browser) <= 128:
        return result_page(False)
    client, secret, cipher, redirect, _ = settings()
    ok = False
    with connection() as conn:
        # Same lock order as disconnect/start/worker, and a single-use challenge consumed before provider requests.
        pending = conn.execute('SELECT id_usuario FROM calendario_google_oauth WHERE estado_hash=%s', (digest(state),)).fetchone()
        if not pending:
            return result_page(False)
        row = conn.execute("SELECT g.* FROM calendario_google g JOIN usuario u USING(id_usuario) WHERE g.id_usuario=%s AND lower(trim(u.tipo))='paciente' FOR UPDATE OF g", (pending['id_usuario'],)).fetchone()
        challenge = conn.execute('SELECT * FROM calendario_google_oauth WHERE estado_hash=%s', (digest(state),)).fetchone()
        if (not row or not challenge or challenge['vence_en'] <= datetime.now(timezone.utc)
            or challenge['generacion'] != row['generacion']
            or not secrets.compare_digest(challenge['navegador_hash'], digest(browser))):
            return result_page(False)
        conn.execute('DELETE FROM calendario_google_oauth WHERE estado_hash=%s', (digest(state),))
        code = request.query_params.get('code', '')
        if request.query_params.get('error') or not code or len(code) > 4096:
            conn.execute("UPDATE calendario_google SET ultimo_error='cancelado' WHERE id_usuario=%s", (row['id_usuario'],))
            return result_page(False)
        try:
            verifier = cipher.decrypt(challenge['verifier_cifrado'].encode()).decode()
            tokens = provider('POST', 'https://oauth2.googleapis.com/token', form=True, data={
                'client_id': client, 'client_secret': secret, 'redirect_uri': redirect, 'code': code,
                'code_verifier': verifier, 'grant_type': 'authorization_code'})
            if SCOPE not in tokens.get('scope', '').split() or not tokens.get('refresh_token') or not tokens.get('access_token'):
                raise ProviderFailure('permisos')
            # One calendar creation per consumed consent. An ambiguous failure requires review, never an automatic retry.
            conn.execute("UPDATE calendario_google SET refresh_cifrado=%s,estado='revision',ultimo_error='crear_calendario' WHERE id_usuario=%s",
                         (cipher.encrypt(tokens['refresh_token'].encode()).decode(), row['id_usuario']))
            calendar = provider('POST', '/calendars', token=tokens['access_token'], data={'summary': 'NURA - Mis citas', 'timeZone': 'America/Mazatlan'})
            if not isinstance(calendar.get('id'), str) or len(calendar['id']) > 1024:
                raise ProviderFailure('respuesta')
            conn.execute("""UPDATE calendario_google SET calendario_id=%s,estado='conectado',ultimo_error=NULL,
                sincronizado_en=NULL,intento_en=NULL,actualizada_en=now() WHERE id_usuario=%s""", (calendar['id'], row['id_usuario']))
            conn.execute('DELETE FROM calendario_google_evento WHERE id_usuario=%s', (row['id_usuario'],))
            ok = True
        except (ProviderFailure, InvalidToken):
            conn.execute("UPDATE calendario_google SET estado=CASE WHEN estado='revision' THEN estado ELSE 'reautorizar' END,ultimo_error=coalesce(ultimo_error,'autorizacion') WHERE id_usuario=%s", (row['id_usuario'],))
    result = result_page(ok)
    result.delete_cookie(COOKIE, path='/')
    return result


@router.delete('/perfil/calendario/google')
def disconnect(request: Request, response: Response, user=Depends(patient_account)):
    require_origin(request)
    settings()
    with connection() as conn:
        # Serializes against a worker. No provider requests can continue after this transaction commits.
        conn.execute('SELECT id_usuario FROM calendario_google WHERE id_usuario=%s FOR UPDATE', (user,)).fetchone()
        conn.execute('DELETE FROM calendario_google WHERE id_usuario=%s', (user,))
    response.headers.update(HEADERS)
    return public_state(None)


def event_payload(row, site):
    return {'summary': 'Cita en NURA',
            'description': ('En línea' if row['modalidad'] == 'virtual' else 'Presencial') + '. Consulta los detalles en NURA: ' + site + '/?cita=' + str(row['id_cita']),
            'status': 'confirmed',
            'start': {'dateTime': row['fecha_inicio'].astimezone(timezone.utc).isoformat()},
            'end': {'dateTime': row['fecha_fin'].astimezone(timezone.utc).isoformat()},
            'reminders': {'useDefault': False}}


def sync_user(user, budget=5, deadline=None):
    client, secret, cipher, _, site = settings()
    with connection() as conn:
        row = conn.execute("SELECT g.* FROM calendario_google g JOIN usuario u USING(id_usuario) WHERE g.id_usuario=%s AND lower(trim(u.tipo))='paciente' FOR UPDATE OF g SKIP LOCKED", (user,)).fetchone()
        if not row or row['estado'] != 'conectado':
            return {'actualizadas': 0, 'pendientes': False}
        if row['intento_en'] and (datetime.now(timezone.utc)-row['intento_en']).total_seconds() < 30:
            return {'actualizadas': 0, 'pendientes': True}
        conn.execute('UPDATE calendario_google SET intento_en=now() WHERE id_usuario=%s', (user,))
        try:
            token = provider('POST', 'https://oauth2.googleapis.com/token', form=True, data={'client_id': client,
                'client_secret': secret, 'refresh_token': cipher.decrypt(row['refresh_cifrado'].encode()).decode(), 'grant_type': 'refresh_token'}).get('access_token')
            if not token:
                raise ProviderFailure('respuesta')
            # Fetch the complete bounded NURA snapshot before removing any stale managed event.
            source = events_for(user)
            wanted = {e['id_cita']: e for e in source if e['estado'] != 'cancelada'}
            managed = {e['id_cita']: e for e in conn.execute('SELECT * FROM calendario_google_evento WHERE id_usuario=%s', (user,)).fetchall()}
            jobs = []
            for ident, event in wanted.items():
                payload = event_payload(event, site)
                version = digest(json.dumps(payload, sort_keys=True, ensure_ascii=False))
                if ident not in managed or managed[ident]['version_hash'] != version:
                    # Hex is a valid subset of Google's base32hex IDs; random connection generation isolates accounts.
                    event_id = 'nura' + digest(str(row['generacion']) + ':' + str(ident))
                    jobs.append((ident, event_id, payload, version))
            for ident, event in managed.items():
                if ident not in wanted:
                    jobs.append((ident, event['evento_id'], None, ''))
            base = '/calendars/' + quote(row['calendario_id'], safe='') + '/events'
            done = 0
            for ident, event_id, payload, version in jobs[:budget]:
                if deadline is not None and time.monotonic() >= deadline:
                    break
                path = base + '/' + event_id
                if payload is None:
                    provider('DELETE', path, token=token, accepted=(404, 410))
                    conn.execute('DELETE FROM calendario_google_evento WHERE id_usuario=%s AND id_cita=%s', (user, ident))
                else:
                    # Fixed ID makes an uncertain insert safe to repeat. Never create a duplicate on retry.
                    answer = provider('POST', base, token=token, data={**payload, 'id': event_id}, accepted=(409,))
                    if answer.get('status') == 409:
                        provider('PATCH', path, token=token, data=payload)
                    conn.execute("""INSERT INTO calendario_google_evento VALUES(%s,%s,%s,%s)
                        ON CONFLICT(id_usuario,id_cita) DO UPDATE SET evento_id=EXCLUDED.evento_id,version_hash=EXCLUDED.version_hash""",
                        (user, ident, event_id, version))
                done += 1
            conn.execute('UPDATE calendario_google SET sincronizado_en=now(),ultimo_error=NULL,actualizada_en=now() WHERE id_usuario=%s', (user,))
            return {'actualizadas': done, 'pendientes': len(jobs) > done}
        except (ProviderFailure, InvalidToken) as failure:
            code = failure.code if isinstance(failure, ProviderFailure) else 'reautorizar'
            conn.execute("UPDATE calendario_google SET ultimo_error=%s,estado=CASE WHEN %s='reautorizar' THEN 'reautorizar' ELSE estado END,actualizada_en=now() WHERE id_usuario=%s", (code, code, user))
            return {'actualizadas': 0, 'pendientes': True, 'error': code}


@router.post('/perfil/calendario/google/sincronizar')
def sync(request: Request, response: Response, user=Depends(patient_account)):
    require_origin(request)
    response.headers.update(HEADERS)
    outcome = sync_user(user)
    if outcome.get('error'):
        raise HTTPException(503, 'No se pudo sincronizar. Consulta el estado y vuelve a conectar si Google solicita autorización.')
    return outcome


def sync_batch(simulate=False):
    try:
        settings()
    except HTTPException:
        return {'configurado': False, 'revisadas': 0}
    with connection() as conn:
        users = conn.execute("SELECT id_usuario FROM calendario_google WHERE estado='conectado' ORDER BY intento_en NULLS FIRST,actualizada_en LIMIT 3").fetchall()
    if simulate:
        return {'configurado': True, 'revisadas': len(users), 'simulacion': True}
    deadline = time.monotonic() + 40
    outcomes = []
    for row in users:
        if time.monotonic() >= deadline:
            break
        outcomes.append(sync_user(row['id_usuario'], budget=5, deadline=deadline))
    return {'configurado': True, 'revisadas': len(outcomes), 'errores': sum(bool(o.get('error')) for o in outcomes)}
