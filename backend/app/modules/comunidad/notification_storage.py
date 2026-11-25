"""Avisos de rechazo privados: el destinatario se deriva de la sesión, nunca del cliente."""
from fastapi import HTTPException

from ..autenticacion.database import connection


def unread_count(user_id):
    with connection() as conn:
        return {"no_leidas": conn.execute("SELECT count(*) AS n FROM public.foro_notificacion "
                                          "WHERE id_usuario = %s AND leida_en IS NULL", (user_id,)).fetchone()["n"]}


def list_notifications(user_id, before=None, limit=20):
    with connection() as conn:
        rows = conn.execute("SELECT n.id, CASE WHEN e.comentario_id IS NULL THEN 'publicacion' ELSE 'comentario' END AS tipo, "
                            "coalesce(e.comentario_id, e.publicacion_id) AS contenido_id, e.motivo, n.creada_en, "
                            "(n.leida_en IS NOT NULL) AS leida FROM public.foro_notificacion n "
                            "JOIN public.foro_moderacion_evento e ON e.id = n.evento_id "
                            "WHERE n.id_usuario = %s AND (%s::bigint IS NULL OR n.id < %s) ORDER BY n.id DESC LIMIT %s",
                            (user_id, before, before, limit + 1)).fetchall()
    return {"notificaciones": rows[:limit], "siguiente": rows[limit - 1]["id"] if len(rows) > limit else None}


def mark_read(user_id, notification_id):
    with connection() as conn:
        row = conn.execute("UPDATE public.foro_notificacion SET leida_en = coalesce(leida_en, now()) "
                           "WHERE id = %s AND id_usuario = %s RETURNING id", (notification_id, user_id)).fetchone()
        if row is None:
            raise HTTPException(404, "La notificación no está disponible.")
    return {"mensaje": "Notificación marcada como leída."}
