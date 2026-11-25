"""Catálogo del Foro. Eliminar desactiva; las publicaciones nunca se borran."""
from fastapi import HTTPException
from psycopg.errors import UniqueViolation

from ..autenticacion.database import connection


def list_tags(manage=False):
    with connection() as conn:
        return conn.execute("SELECT e.id, e.nombre, e.activa FROM public.foro_etiqueta e "
                            "WHERE %s OR e.activa OR EXISTS (SELECT 1 FROM public.foro_publicacion p "
                            "WHERE p.etiqueta = e.nombre AND p.estado = 'Visible') ORDER BY lower(e.nombre), e.id",
                            (manage,)).fetchall()


def require_tag(conn, name, allow_inactive=False):
    if name is None:
        return None
    row = conn.execute("SELECT id, nombre, activa FROM public.foro_etiqueta WHERE nombre = %s FOR SHARE", (name,)).fetchone()
    if row is None or (not row["activa"] and not allow_inactive):
        raise HTTPException(422, "La etiqueta ya no está disponible. Actualiza el catálogo o elige otra.")
    return row


def create_tag(data):
    try:
        with connection() as conn:
            # Reutilizar una etiqueta desactivada, sin crear duplicados históricos.
            row = conn.execute("SELECT id, nombre, activa FROM public.foro_etiqueta WHERE lower(nombre) = lower(%s) FOR UPDATE",
                               (data.nombre,)).fetchone()
            if row:
                if row["activa"]:
                    raise HTTPException(409, "Ya existe una etiqueta con ese nombre.")
                return conn.execute("UPDATE public.foro_etiqueta SET activa = true WHERE id = %s RETURNING id, nombre, activa",
                                    (row["id"],)).fetchone()
            return conn.execute("INSERT INTO public.foro_etiqueta (nombre) VALUES (%s) RETURNING id, nombre, activa",
                                (data.nombre,)).fetchone()
    except UniqueViolation:
        raise HTTPException(409, "Ya existe una etiqueta con ese nombre.") from None


def rename_tag(tag_id, data):
    try:
        with connection() as conn:
            row = conn.execute("SELECT nombre FROM public.foro_etiqueta WHERE id = %s AND activa FOR UPDATE", (tag_id,)).fetchone()
            if row is None:
                raise HTTPException(404, "La etiqueta no está disponible.")
            if row["nombre"] != data.nombre:
                # Invalidar formularios de moderación abiertos antes del cambio de etiqueta.
                conn.execute("UPDATE public.foro_publicacion SET version = version + 1 WHERE etiqueta = %s", (row["nombre"],))
            return conn.execute("UPDATE public.foro_etiqueta SET nombre = %s WHERE id = %s RETURNING id, nombre, activa",
                                (data.nombre, tag_id)).fetchone()
    except UniqueViolation:
        raise HTTPException(409, "Ya existe una etiqueta con ese nombre.") from None


def delete_tag(tag_id):
    with connection() as conn:
        row = conn.execute("UPDATE public.foro_etiqueta SET activa = false WHERE id = %s RETURNING id, nombre, activa", (tag_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "La etiqueta no existe.")
        return row
