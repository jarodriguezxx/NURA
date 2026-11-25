"""Foro común: autoría real, consultas acotadas y sin datos de perfil privados."""
from fastapi import HTTPException

from ..autenticacion.database import connection
from .tag_storage import require_tag

AUTHOR = "CASE WHEN u.usar_pseudonimo AND nullif(btrim(u.pseudonimo), '') IS NOT NULL THEN u.pseudonimo ELSE u.nombre END"
POST_COLUMNS = f"""p.id, p.texto, p.etiqueta, p.creada_en, p.actualizada_en, p.estado,
    {AUTHOR} AS autor, (p.id_usuario = %(user)s) AS propia,
    (SELECT count(*) FROM public.foro_apoyo a WHERE a.publicacion_id = p.id) AS apoyos,
    EXISTS (SELECT 1 FROM public.foro_apoyo a WHERE a.publicacion_id = p.id AND a.id_usuario = %(user)s) AS apoyado,
    (SELECT count(*) FROM public.foro_comentario c WHERE c.publicacion_id = p.id AND c.estado = 'Visible') AS total_comentarios"""

COMMENT_COLUMNS = f"c.id, c.texto, c.creada_en, c.estado, {AUTHOR} AS autor, (c.id_usuario = %(user)s) AS propia"


def can_review(conn, user_id):
    return conn.execute("SELECT 1 FROM public.usuario u JOIN public.especialistas e ON e.id_usuario = u.id_usuario "
                        "WHERE u.id_usuario = %s AND u.tipo = 'Nutrióloga' AND e.estado = true", (user_id,)).fetchone() is not None


def _safe_content(row, moderator):
    if row["estado"] == "Rechazado" and not row["propia"] and not moderator:
        return {"id": row["id"], "estado": "NoDisponible"}
    return row


def get_post(conn, post_id, user_id):
    row = conn.execute(f"SELECT {POST_COLUMNS} FROM public.foro_publicacion p "
                       "JOIN public.usuario u ON u.id_usuario = p.id_usuario WHERE p.id = %(id)s "
                       "AND (p.estado = 'Visible' OR (p.id_usuario = %(user)s AND p.estado IN ('Pendiente', 'Rechazado')))",
                       {"id": post_id, "user": user_id}).fetchone()
    if row is None:
        raise HTTPException(404, "La publicación no existe.")
    return row


def list_posts(user_id, before=None, limit=20, tag=None):
    with connection() as conn:
        moderator = can_review(conn, user_id)
        rows = conn.execute(f"SELECT {POST_COLUMNS} FROM public.foro_publicacion p "
                            "JOIN public.usuario u ON u.id_usuario = p.id_usuario "
                            "WHERE (p.estado IN ('Visible', 'Rechazado') OR (p.estado = 'Pendiente' AND (p.id_usuario = %(user)s OR %(moderator)s))) "
                            "AND (%(tag)s::text IS NULL OR (p.etiqueta = %(tag)s AND "
                            "(p.estado <> 'Rechazado' OR p.id_usuario = %(user)s OR %(moderator)s))) "
                            "AND (%(before)s::bigint IS NULL OR p.id < %(before)s) ORDER BY p.id DESC LIMIT %(limit)s",
                            {"user": user_id, "moderator": moderator, "tag": tag, "before": before, "limit": limit + 1}).fetchall()
    return {"publicaciones": [_safe_content(row, moderator) for row in rows[:limit]],
            "siguiente": rows[limit - 1]["id"] if len(rows) > limit else None}


def create_post(user_id, data):
    with connection() as conn:
        require_tag(conn, data.etiqueta)
        post_id = conn.execute("INSERT INTO public.foro_publicacion (id_usuario, texto, etiqueta, estado) VALUES (%s, %s, %s, 'Pendiente') RETURNING id",
                               (user_id, data.texto, data.etiqueta)).fetchone()["id"]
        return get_post(conn, post_id, user_id)


def edit_post(user_id, post_id, data):
    with connection() as conn:
        tag = require_tag(conn, data.etiqueta, allow_inactive=True)
        row = conn.execute("SELECT id_usuario, etiqueta FROM public.foro_publicacion WHERE id = %s AND estado IN ('Visible', 'Pendiente', 'Rechazado') FOR UPDATE", (post_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "La publicación no existe.")
        if row["id_usuario"] != user_id:
            raise HTTPException(403, "Solo puedes editar tus propias publicaciones.")
        if tag and not tag["activa"] and row["etiqueta"] != tag["nombre"]:
            raise HTTPException(422, "Elige una etiqueta activa o deja la publicación sin etiqueta.")
        conn.execute("UPDATE public.foro_publicacion SET texto = %s, etiqueta = %s, estado = 'Pendiente', actualizada_en = now(), version = version + 1 WHERE id = %s",
                     (data.texto, data.etiqueta, post_id))
        return get_post(conn, post_id, user_id)


def require_post(conn, post_id):
    if conn.execute("SELECT id FROM public.foro_publicacion WHERE id = %s AND estado = 'Visible' FOR SHARE", (post_id,)).fetchone() is None:
        raise HTTPException(404, "La publicación no existe.")


def list_comments(user_id, post_id, after=None, limit=30):
    with connection() as conn:
        require_post(conn, post_id)
        moderator = can_review(conn, user_id)
        rows = conn.execute(f"SELECT {COMMENT_COLUMNS} FROM public.foro_comentario c "
                            "JOIN public.usuario u ON u.id_usuario = c.id_usuario WHERE c.publicacion_id = %(post)s "
                            "AND (c.estado IN ('Visible', 'Rechazado') OR (c.estado = 'Pendiente' AND (c.id_usuario = %(user)s OR %(moderator)s))) "
                            "AND (%(after)s::bigint IS NULL OR c.id > %(after)s) ORDER BY c.id LIMIT %(limit)s",
                            {"user": user_id, "moderator": moderator, "post": post_id, "after": after, "limit": limit + 1}).fetchall()
    return {"comentarios": [_safe_content(row, moderator) for row in rows[:limit]],
            "siguiente": rows[limit - 1]["id"] if len(rows) > limit else None}


def create_comment(user_id, post_id, data):
    with connection() as conn:
        require_post(conn, post_id)
        comment_id = conn.execute("INSERT INTO public.foro_comentario (publicacion_id, id_usuario, texto, estado) VALUES (%s, %s, %s, 'Pendiente') RETURNING id",
                                  (post_id, user_id, data.texto)).fetchone()["id"]
        return conn.execute(f"SELECT {COMMENT_COLUMNS} FROM public.foro_comentario c "
                            "JOIN public.usuario u ON u.id_usuario = c.id_usuario WHERE c.id = %(id)s",
                            {"user": user_id, "id": comment_id}).fetchone()


def set_support(user_id, post_id, supported):
    with connection() as conn:
        require_post(conn, post_id)
        if supported:
            conn.execute("INSERT INTO public.foro_apoyo (publicacion_id, id_usuario) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                         (post_id, user_id))
        else:
            conn.execute("DELETE FROM public.foro_apoyo WHERE publicacion_id = %s AND id_usuario = %s", (post_id, user_id))
        return get_post(conn, post_id, user_id)
