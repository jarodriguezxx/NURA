"""Patient responsibility. Disabled by default; enable only after migration."""
import os
from fastapi import HTTPException
from app.modules.autenticacion.database import connection
from app.modules.autenticacion.service import _rol_por_tipo


def enabled():
    return os.getenv('PACIENTES_POR_NUTRIOLOGA', '0') == '1'


def active_nutritionist(user_id):
    with connection() as conn:
        row = conn.execute('SELECT u.tipo,e.estado FROM public.usuario u JOIN public.especialistas e USING(id_usuario) WHERE u.id_usuario=%s', (user_id,)).fetchone()
    if row is None or not row['estado'] or _rol_por_tipo(row['tipo']) != 'Nutrióloga':
        raise HTTPException(403, 'Tu cuenta no es una nutrióloga activa.')
    return user_id


def assigned_users(specialist):
    """None retains legacy behavior; an empty list grants no patient access."""
    if not enabled():
        return None
    with connection() as conn:
        return [r['id_paciente_usuario'] for r in conn.execute(
            'SELECT id_paciente_usuario FROM public.paciente_nutriologa WHERE id_nutriologa_usuario=%s', (specialist,)).fetchall()]


def require_patient(user_id, specialist):
    if not enabled():
        return
    with connection() as conn:
        allowed = conn.execute('SELECT 1 FROM public.paciente_nutriologa WHERE id_paciente_usuario=%s AND id_nutriologa_usuario=%s', (user_id, specialist)).fetchone()
    if not allowed:
        raise HTTPException(404, 'La paciente no está disponible para tu cuenta.')
