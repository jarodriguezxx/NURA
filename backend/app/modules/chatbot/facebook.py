"""Intención «última publicación»: la publicación más reciente de la página de Facebook de Flor de higo.

No habla con Facebook por su cuenta: usa `list_facebook_posts`, la misma función que alimenta la
pestaña Comunidad, así que comparte su configuración, su validación de enlaces (solo https de
facebook.com) y sus límites. Si Facebook no responde, se dice con claridad y no se inventa nada.
Es información pública de la página: la ven todos los roles.
"""
import logging
import re
from datetime import datetime, timezone

from .citas import MESES, _zona
from .resultado import Resultado, boton, negrita, tarjeta

logger = logging.getLogger("nura.chatbot")
MAX_RESUMEN = 160


def _leer_publicaciones():
    """Publicaciones del feed (las fijadas primero). La importación va aquí para no cargar Comunidad si no se usa."""
    from app.modules.comunidad.service import list_facebook_posts
    return list(list_facebook_posts().posts)


def _resumen(mensaje):
    limpio = re.sub(r"\s+", " ", (mensaje or "").replace("**", "")).strip()
    if len(limpio) <= MAX_RESUMEN:
        return limpio
    return limpio[:MAX_RESUMEN].rsplit(" ", 1)[0].rstrip(",.;: ") + "…"


def ultima_publicacion(cuenta, texto, contexto=None):
    try:
        publicaciones = _leer_publicaciones()
    except Exception as error:  # Facebook sin configurar, sin red o con la ficha vencida
        # Solo el tipo de error en el registro: el mensaje podría traer datos de la configuración.
        logger.warning("facebook no disponible: %s", type(error).__name__)
        return Resultado("No pude consultar Facebook en este momento. Inténtalo de nuevo más tarde.", False)

    if not publicaciones:
        return Resultado(f"Todavía no hay publicaciones en la página de {negrita('Flor de higo')}.", False)

    # «Última» = la más reciente por fecha; las fijadas pueden ser más antiguas aunque salgan primero.
    sin_fecha = datetime.min.replace(tzinfo=timezone.utc)
    publicacion = max(publicaciones, key=lambda p: getattr(p, "created_time", None) or sin_fecha)

    _, zona = _zona((contexto or {}).get("zona"))
    creada = getattr(publicacion, "created_time", None)
    fecha = None
    if creada is not None:
        local = creada.astimezone(zona)
        fecha = f"{local.day} de {MESES[local.month - 1]} de {local.year}"
    resumen = _resumen(getattr(publicacion, "message", None))
    detalle = " · ".join(parte for parte in (fecha, resumen) if parte) or "Publicación sin texto"

    enlace = getattr(publicacion, "permalink_url", None)
    tarjetas = (tarjeta("Última publicación en Facebook", None, detalle=detalle,
                        etiquetas=["Fijada" if getattr(publicacion, "pinned", False) else None],
                        enlace=enlace, etiqueta_enlace="Ver en Facebook"),)
    return Resultado(f"Esta es la última publicación de la página de {negrita('Flor de higo')}:", True, tarjetas,
                     (boton("comunidad", "Ir a Comunidad"),))