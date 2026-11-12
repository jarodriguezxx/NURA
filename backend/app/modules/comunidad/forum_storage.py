"""Foro común: autoría real, consultas acotadas y sin datos de perfil privados."""
from fastapi import HTTPException

from ..autenticacion.database import connection

AUTHOR = "CASE WHEN u.usar_pseudonimo AND nullif(btrim(u.pseudonimo), '') IS NOT NULL THEN u.pseudonimo ELSE u.nombre END"
POST_COLUMNS = f"""p.id, p.texto, p.etiqueta, p.creada_en, p.actualizada_en,
    {AUTHOR} AS autor, (p.id_usuario = %(user)s) AS propia,
    (SELECT count(*) FROM public.foro_apoyo a WHERE a.publicacion_id = p.id) AS apoyos,
    EXISTS (SELECT 1 FROM public.foro_apoyo a WHERE a.publicacion_id = p.id AND a.id_usuario = %(user)s) AS apoyado,
    (SELECT count(*) FROM public.foro_comentario c WHERE c.publicacion_id = p.id AND c.estado = 'Visible') AS total_comentarios"""


def get_post(conn, post_id, user_id):
    row = conn.execute(f"SELECT {POST_COLUMNS} FROM public.foro_publicacion p "
                       "JOIN public.usuario u ON u.id_usuario = p.id_usuario WHERE p.id = %(id)s AND p.estado = 'Visible'",
                       {"id": post_id, "user": user_id}).fetchone()
    if row is None:
        raise HTTPException(404, "La publicación no existe.")
    return row


def list_posts(user_id, before=None, limit=20):
    with connection() as conn:
        rows = conn.execute(f"SELECT {POST_COLUMNS} FROM public.foro_publicacion p "
                            "JOIN public.usuario u ON u.id_usuario = p.id_usuario "
                            "WHERE p.estado = 'Visible' AND (%(before)s::bigint IS NULL OR p.id < %(before)s) ORDER BY p.id DESC LIMIT %(limit)s",
                            {"user": user_id, "before": before, "limit": limit + 1}).fetchall()
    return {"publicaciones": rows[:limit], "siguiente": rows[limit - 1]["id"] if len(rows) > limit else None}


def create_post(user_id, data):
    with connection() as conn:
        post_id = conn.execute("INSERT INTO public.foro_publicacion (id_usuario, texto, etiqueta) VALUES (%s, %s, %s) RETURNING id",
                               (user_id, data.texto, data.etiqueta)).fetchone()["id"]
        return get_post(conn, post_id, user_id)


def edit_post(user_id, post_id, data):
    with connection() as conn:
        row = conn.execute("SELECT id_usuario FROM public.foro_publicacion WHERE id = %s AND estado = 'Visible' FOR UPDATE", (post_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "La publicación no existe.")
        if row["id_usuario"] != user_id:
            raise HTTPException(403, "Solo puedes editar tus propias publicaciones.")
        conn.execute("UPDATE public.foro_publicacion SET texto = %s, etiqueta = %s, actualizada_en = now(), version = version + 1 WHERE id = %s",
                     (data.texto, data.etiqueta, post_id))
        return get_post(conn, post_id, user_id)


def require_post(conn, post_id):
    if conn.execute("SELECT id FROM public.foro_publicacion WHERE id = %s AND estado = 'Visible' FOR SHARE", (post_id,)).fetchone() is None:
        raise HTTPException(404, "La publicación no existe.")


def list_comments(user_id, post_id, after=None, limit=30):
    with connection() as conn:
        require_post(conn, post_id)
        rows = conn.execute(f"SELECT c.id, c.texto, c.creada_en, {AUTHOR} AS autor FROM public.foro_comentario c "
                            "JOIN public.usuario u ON u.id_usuario = c.id_usuario WHERE c.publicacion_id = %s AND c.estado = 'Visible' "
                            "AND (%s::bigint IS NULL OR c.id > %s) ORDER BY c.id LIMIT %s",
                            (post_id, after, after, limit + 1)).fetchall()
    return {"comentarios": rows[:limit], "siguiente": rows[limit - 1]["id"] if len(rows) > limit else None}


def create_comment(user_id, post_id, data):
    with connection() as conn:
        require_post(conn, post_id)
        comment_id = conn.execute("INSERT INTO public.foro_comentario (publicacion_id, id_usuario, texto) VALUES (%s, %s, %s) RETURNING id",
                                  (post_id, user_id, data.texto)).fetchone()["id"]
        return conn.execute(f"SELECT c.id, c.texto, c.creada_en, {AUTHOR} AS autor FROM public.foro_comentario c "
                            "JOIN public.usuario u ON u.id_usuario = c.id_usuario WHERE c.id = %s", (comment_id,)).fetchone()


def set_support(user_id, post_id, supported):
    with connection() as conn:
        require_post(conn, post_id)
        if supported:
            conn.execute("INSERT INTO public.foro_apoyo (publicacion_id, id_usuario) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                         (post_id, user_id))
        else:
            conn.execute("DELETE FROM public.foro_apoyo WHERE publicacion_id = %s AND id_usuario = %s", (post_id, user_id))
        return get_post(conn, post_id, user_id)
