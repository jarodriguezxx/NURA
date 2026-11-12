"""Selección global de la página; el límite se garantiza también en PostgreSQL."""
import os

from fastapi import HTTPException

from ..autenticacion.database import connection


def list_pins(page_id):
    if os.getenv("AUTH_MODE", "postgres") == "demo":
        return []  # El modo demo no inventa una administradora ni persistencia.
    with connection() as conn:
        return conn.execute(
            "SELECT post_id, posicion FROM public.facebook_fijada WHERE page_id = %s ORDER BY posicion",
            (page_id,),
        ).fetchall()


def set_pin(page_id, post_id, actor_id, pinned, actor_role="Admin"):
    with connection() as conn:
        # Serializa las escrituras de la misma página, incluso desde otros procesos.
        conn.execute("SELECT pg_advisory_xact_lock(7261, hashtext(%s))", (page_id,))
        rows = conn.execute(
            "SELECT post_id, posicion FROM public.facebook_fijada WHERE page_id = %s ORDER BY posicion",
            (page_id,),
        ).fetchall()
        current = next((row for row in rows if row["post_id"] == post_id), None)
        if pinned and current is None:
            available = next((slot for slot in range(1, 4) if slot not in {r["posicion"] for r in rows}), None)
            if available is None:
                raise HTTPException(409, "Ya hay tres publicaciones fijadas. Desfija una antes de añadir otra.")
            conn.execute(
                "INSERT INTO public.facebook_fijada (page_id, posicion, post_id) VALUES (%s, %s, %s)",
                (page_id, available, post_id),
            )
        elif not pinned and current is not None:
            conn.execute("DELETE FROM public.facebook_fijada WHERE page_id = %s AND post_id = %s", (page_id, post_id))
        else:
            return rows  # Reintento idempotente, sin duplicar auditoría.
        conn.execute(
            "INSERT INTO public.facebook_fijada_evento (page_id, post_id, admin_id, accion, actor_id, actor_rol) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (page_id, post_id, actor_id if actor_role == "Admin" else None,
             "fijar" if pinned else "desfijar", actor_id, actor_role),
        )
        return conn.execute(
            "SELECT post_id, posicion FROM public.facebook_fijada WHERE page_id = %s ORDER BY posicion",
            (page_id,),
        ).fetchall()
