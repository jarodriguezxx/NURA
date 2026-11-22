"""Recuperacion por correo: secreto de un uso, expiracion y limites persistentes."""
import hashlib
import hmac
import logging
import secrets
from html import escape
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
from fastapi import HTTPException
from recordatorios_actividades import configuracion
from app.mailer import enviar
from .database import connection
from .service import HASHER, SECRET_KEY, _demo_mode

GENERIC = {'mensaje': 'Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña. Revisa también spam.'}
INVALID = 'El enlace venció o ya fue utilizado. Solicita uno nuevo.'


def digest(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def _entregar(contenido, identificador):
    try:
        enviar(contenido, identificador)
    except Exception:
        # No registrar correo, token, cuerpo SMTP ni respuesta del proveedor.
        logging.getLogger('nura.recovery').warning('No se confirmo un correo de recuperacion.')


def solicitar(correo, background):
    if _demo_mode():
        raise HTTPException(503, 'La recuperación no está disponible en la demostración.')
    try:
        *_rest, sitio = configuracion()
    except ValueError:
        raise HTTPException(503, 'El correo no está disponible por el momento. Intenta más tarde.') from None
    correo = str(correo).strip().lower()
    clave = hmac.new(SECRET_KEY.encode(), correo.encode(), hashlib.sha256).hexdigest()
    now = datetime.now(timezone.utc)
    token = secrets.token_urlsafe(32)
    with connection() as conn:
        # Un lock comun impide eludir el limite global con solicitudes simultaneas.
        conn.execute('SELECT pg_advisory_xact_lock(73646,1)')
        conn.execute('DELETE FROM public.recuperacion_limite WHERE NOT EXISTS (SELECT 1 FROM unnest(solicitudes) x WHERE x > %s)', (now-timedelta(hours=1),))
        conn.execute('DELETE FROM public.recuperacion_contrasena WHERE vence_en < %s', (now-timedelta(days=1),))
        all_count = conn.execute('SELECT count(*) AS n FROM public.recuperacion_limite, unnest(solicitudes) x WHERE x > %s', (now-timedelta(hours=1),)).fetchone()['n']
        row = conn.execute('SELECT solicitudes FROM public.recuperacion_limite WHERE clave=%s FOR UPDATE',(clave,)).fetchone()
        recent = [x for x in (row['solicitudes'] if row else []) if x > now-timedelta(hours=1)]
        if len(recent)>=3 or (recent and recent[-1] > now-timedelta(seconds=60)) or all_count>=60:
            return GENERIC
        conn.execute('INSERT INTO public.recuperacion_limite(clave,solicitudes) VALUES(%s,%s) ON CONFLICT(clave) DO UPDATE SET solicitudes=EXCLUDED.solicitudes',(clave,recent+[now]))
        user = conn.execute("SELECT id_usuario AS id,contrasena,'usuario' AS tipo FROM public.usuario WHERE lower(correo)=%s",(correo,)).fetchone()
        if user is None:
            user = conn.execute("SELECT id_admin AS id,contrasena,'admin' AS tipo FROM public.admins WHERE lower(correo)=%s",(correo,)).fetchone()
        if user is None:
            return GENERIC
        conn.execute('DELETE FROM public.recuperacion_contrasena WHERE cuenta_tipo=%s AND cuenta_id=%s',(user['tipo'],user['id']))
        conn.execute('INSERT INTO public.recuperacion_contrasena(token_hash,cuenta_tipo,cuenta_id,contrasena_firma,vence_en) VALUES(%s,%s,%s,%s,%s)',(digest(token),user['tipo'],user['id'],digest(user['contrasena'] or ''),now+timedelta(minutes=20)))
    link = sitio+'/restablecer-contrasena#'+urlencode({'token':token})
    contenido = {'to':[correo], 'subject':'Restablece tu contraseña de NURA',
        'text': 'Solicitaste cambiar tu contraseña de NURA. El enlace vence en 20 minutos y solo puede utilizarse una vez.\n'+link+'\nSi no lo solicitaste, ignora este correo. Tu contraseña no ha cambiado.',
        'html':'<div lang="es" style="font:16px sans-serif;max-width:560px"><h1 style="font-size:24px">Restablece tu contraseña</h1><p>Este enlace vence en 20 minutos y solo se puede utilizar una vez.</p><p><a style="display:inline-block;background:#581e4b;color:white;padding:14px 20px;border-radius:8px" href="'+escape(link,quote=True)+'">Elegir nueva contraseña</a></p><p>Si no lo solicitaste, ignora este correo. Tu contraseña no ha cambiado.</p></div>'}
    background.add_task(_entregar, contenido, 'nura-recuperacion-'+digest(token))
    return GENERIC


def restablecer(token, password):
    with connection() as conn:
        row = conn.execute('SELECT * FROM public.recuperacion_contrasena WHERE token_hash=%s FOR UPDATE',(digest(token),)).fetchone()
        now = datetime.now(timezone.utc)
        if row is None or row['usada_en'] is not None or row['vence_en'] <= now:
            raise HTTPException(400, INVALID)
        # Los nombres SQL son constantes elegidas por el servidor, nunca por el cliente.
        table, pk = ('usuario','id_usuario') if row['cuenta_tipo']=='usuario' else ('admins','id_admin')
        user = conn.execute(f'SELECT contrasena FROM public.{table} WHERE {pk}=%s FOR UPDATE',(row['cuenta_id'],)).fetchone()
        if user is None or not hmac.compare_digest(digest(user['contrasena'] or ''),row['contrasena_firma']):
            raise HTTPException(400, INVALID)
        nuevo_hash = HASHER.hash(password)
        extra = ', must_change_password=false' if table=='usuario' else ''
        conn.execute(f'UPDATE public.{table} SET contrasena=%s{extra} WHERE {pk}=%s',(nuevo_hash,row['cuenta_id']))
        conn.execute('INSERT INTO public.revocacion_sesion(cuenta_tipo,cuenta_id,desde) VALUES(%s,%s,%s) ON CONFLICT(cuenta_tipo,cuenta_id) DO UPDATE SET desde=EXCLUDED.desde',(row['cuenta_tipo'],row['cuenta_id'],now))
        conn.execute('UPDATE public.recuperacion_contrasena SET usada_en=%s WHERE cuenta_tipo=%s AND cuenta_id=%s',(now,row['cuenta_tipo'],row['cuenta_id']))
    return {'mensaje':'Tu contraseña se actualizó. Ya puedes iniciar sesión con ella.'}
