"""Moderación manual del Foro; ninguna operación escribe en Facebook."""
from fastapi import HTTPException

from ..autenticacion.database import connection
from .forum_storage import AUTHOR, require_post

TABLES = {"publicacion": "public.foro_publicacion", "comentario": "public.foro_comentario"}
CONTENTS = f"""
    SELECT p.id * 2 AS clave, 'publicacion'::text AS tipo, p.id, p.id AS publicacion_id,
           null::bigint AS comentario_id, p.texto, {AUTHOR} AS autor, p.estado, p.version,
           null::text AS contexto, p.estado AS estado_publicacion, p.creada_en
    FROM public.foro_publicacion p JOIN public.usuario u ON u.id_usuario = p.id_usuario
    UNION ALL
    SELECT c.id * 2 + 1, 'comentario', c.id, c.publicacion_id, c.id, c.texto,
           {AUTHOR}, c.estado, c.version, p.texto, p.estado, c.creada_en
    FROM public.foro_comentario c JOIN public.usuario u ON u.id_usuario = c.id_usuario
    JOIN public.foro_publicacion p ON p.id = c.publicacion_id
"""
CONTENT_SELECT = f"""SELECT t.*,
    (SELECT count(*) FROM public.foro_reporte r WHERE r.publicacion_id = t.publicacion_id
     AND r.comentario_id IS NOT DISTINCT FROM t.comentario_id AND r.estado = 'Pendiente') AS total_reportes
    FROM ({CONTENTS}) t"""
PENDING_CONTENT = """(t.estado = 'Pendiente' OR (t.estado = 'Visible' AND EXISTS (
    SELECT 1 FROM public.foro_reporte r WHERE r.publicacion_id = t.publicacion_id
    AND r.comentario_id IS NOT DISTINCT FROM t.comentario_id AND r.estado = 'Pendiente')))"""


def _content(conn, kind, content_id):
    row = conn.execute(CONTENT_SELECT + " WHERE t.tipo = %s AND t.id = %s", (kind, content_id)).fetchone()
    if row is None:
        raise HTTPException(404, "El contenido no está disponible.")
    return row


def get_content(kind, content_id):
    with connection() as conn:
        return _content(conn, kind, content_id)


def _lock(conn, kind, content_id, visible_only=False):
    if kind == "comentario":
        parent = conn.execute("SELECT publicacion_id FROM public.foro_comentario WHERE id = %s", (content_id,)).fetchone()
        if parent is None:
            raise HTTPException(404, "El contenido no está disponible.")
        if visible_only:
            require_post(conn, parent["publicacion_id"])
        else:
            conn.execute("SELECT id FROM public.foro_publicacion WHERE id = %s FOR SHARE", (parent["publicacion_id"],))
    row = conn.execute(f"SELECT * FROM {TABLES[kind]} WHERE id = %s FOR UPDATE", (content_id,)).fetchone()
    if row is None or (visible_only and row["estado"] != "Visible"):
        raise HTTPException(404, "El contenido no está disponible.")
    return row


def report(user_id, kind, content_id, data):
    with connection() as conn:
        row = _lock(conn, kind, content_id, visible_only=True)
        parent_id = content_id if kind == "publicacion" else row["publicacion_id"]
        comment_id = content_id if kind == "comentario" else None
        conn.execute("INSERT INTO public.foro_reporte (publicacion_id, comentario_id, reportante_id, motivo, detalle, texto_reportado, version_reportada) "
                     "VALUES (%s, %s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
                     (parent_id, comment_id, user_id, data.motivo, data.detalle, row["texto"], row["version"]))
    return {"mensaje": "Reporte enviado para revisión."}


def reports_page(before=None, limit=20, kind=None, content_id=None):
    with connection() as conn:
        rows = conn.execute("SELECT id, publicacion_id, comentario_id, motivo, detalle, texto_reportado, version_reportada, creada_en "
                            "FROM public.foro_reporte WHERE estado = 'Pendiente' "
                            "AND (%s::text IS NULL OR CASE WHEN comentario_id IS NULL THEN 'publicacion' ELSE 'comentario' END = %s) "
                            "AND (%s::bigint IS NULL OR coalesce(comentario_id, publicacion_id) = %s) "
                            "AND (%s::bigint IS NULL OR id < %s) ORDER BY id DESC LIMIT %s",
                            (kind, kind, content_id, content_id, before, before, limit + 1)).fetchall()
        reports = []
        for row in rows[:limit]:
            parent = row.pop("publicacion_id")
            comment = row.pop("comentario_id")
            row["contenido"] = _content(conn, "comentario" if comment else "publicacion", comment or parent)
            reports.append(row)
    return {"reportes": reports, "siguiente": rows[limit - 1]["id"] if len(rows) > limit else None}


def hidden_page(state, before=None, limit=20):
    with connection() as conn:
        rows = conn.execute(CONTENT_SELECT + " WHERE t.estado = %s AND (%s::bigint IS NULL OR t.clave < %s) ORDER BY t.clave DESC LIMIT %s",
                            (state, before, before, limit + 1)).fetchall()
    return {"contenidos": rows[:limit], "siguiente": rows[limit - 1]["clave"] if len(rows) > limit else None}


def queue_page(group, before=None, limit=20):
    condition = PENDING_CONTENT if group == "pendientes" else "t.estado IN ('Rechazado', 'Oculto', 'Retirado')"
    with connection() as conn:
        rows = conn.execute(CONTENT_SELECT + " WHERE " + condition +
                            " AND (%s::bigint IS NULL OR t.clave < %s) ORDER BY t.clave DESC LIMIT %s",
                            (before, before, limit + 1)).fetchall()
    return {"contenidos": rows[:limit], "siguiente": rows[limit - 1]["clave"] if len(rows) > limit else None}


def pending_count():
    with connection() as conn:
        reports = conn.execute("SELECT count(*) AS n FROM public.foro_reporte WHERE estado = 'Pendiente'").fetchone()["n"]
        review = conn.execute("SELECT (SELECT count(*) FROM public.foro_publicacion WHERE estado = 'Pendiente') + "
                              "(SELECT count(*) FROM public.foro_comentario WHERE estado = 'Pendiente') AS n").fetchone()["n"]
        pending = conn.execute(f"SELECT count(*) AS n FROM ({CONTENTS}) t WHERE {PENDING_CONTENT}").fetchone()["n"]
        return {"pendientes": pending, "reportes": reports, "revision": review}


def decide(user_id, kind, content_id, data):
    with connection() as conn:
        row = _lock(conn, kind, content_id)
        if row["version"] != data.version:
            raise HTTPException(409, "El contenido cambió. Actualiza antes de decidir.")
        action = data.accion
        if action == "quitar":
            action = "rechazar" if row["estado"] == "Pendiente" else "retirar"
        elif action == "aprobar" and row["estado"] in {"Oculto", "Retirado", "Rechazado"}:
            action = "restaurar"
        transitions = {"mantener": ("Visible", {"Visible"}), "ocultar": ("Oculto", {"Visible"}),
                       "restaurar": ("Visible", {"Oculto", "Retirado", "Rechazado"}), "retirar": ("Retirado", {"Visible", "Oculto"}),
                       "aprobar": ("Visible", {"Pendiente", "Visible"}), "rechazar": ("Rechazado", {"Pendiente"})}
        next_state, allowed = transitions[action]
        if row["estado"] not in allowed:
            raise HTTPException(409, "La acción no corresponde al estado actual. Actualiza el contenido.")
        parent_id = content_id if kind == "publicacion" else row["publicacion_id"]
        comment_id = content_id if kind == "comentario" else None
        conn.execute(f"UPDATE {TABLES[kind]} SET estado = %s, version = version + 1 WHERE id = %s", (next_state, content_id))
        event_id = conn.execute("INSERT INTO public.foro_moderacion_evento "
                                "(publicacion_id, comentario_id, moderadora_id, accion, estado_anterior, estado_nuevo, version_anterior, motivo) "
                                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id",
                                 (parent_id, comment_id, user_id, action, row["estado"], next_state, row["version"], data.motivo)).fetchone()["id"]
        if next_state in {"Rechazado", "Oculto", "Retirado"}:
            conn.execute("INSERT INTO public.foro_notificacion (id_usuario, evento_id) VALUES (%s, %s)", (row["id_usuario"], event_id))
        conn.execute("UPDATE public.foro_reporte SET estado = 'Resuelto', resuelta_en = now(), evento_id = %s "
                     "WHERE publicacion_id = %s AND comentario_id IS NOT DISTINCT FROM %s AND estado = 'Pendiente'",
                     (event_id, parent_id, comment_id))
        return _content(conn, kind, content_id)
