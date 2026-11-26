"""Forma de lo que devuelve cada intención: texto con formato, tarjetas y botones.

El texto admite un formato mínimo: **negrita** y líneas que empiezan con «• ». El frontend lo
dibuja sin HTML, así que ningún dato de la base puede inyectar código en la pantalla.

Los botones y tarjetas no llevan direcciones: llevan un `destino` lógico («agenda», «comunidad»...)
que cada panel traduce a su propia pestaña. Si un panel no tiene ese destino, el botón no se muestra.
"""
from dataclasses import dataclass
from urllib.parse import urlparse


@dataclass(frozen=True)
class Resultado:
    texto: str
    encontrado: bool = False
    tarjetas: tuple = ()   # cada una: {"titulo", "destino", "detalle", "etiquetas"}
    botones: tuple = ()    # cada uno: {"destino", "etiqueta"}


def negrita(valor):
    """Resalta un dato. Se quitan los ** del propio dato para que no rompa el formato."""
    return "**" + str(valor).replace("**", "").strip() + "**"


def enlace_seguro(url, anfitriones=("meet.google.com", "www.facebook.com", "facebook.com", "m.facebook.com", "fb.com", "www.fb.com")):
    """Solo se acepta una dirección https de un sitio esperado; cualquier otra cosa se descarta."""
    try:
        partes = urlparse(str(url).strip())
    except ValueError:
        return None
    if partes.scheme != "https" or partes.hostname not in anfitriones:
        return None
    return partes.geturl()


def tarjeta(titulo, destino, detalle=None, etiquetas=(), enlace=None, etiqueta_enlace=None, persona=False):
    """`destino` lleva a una pestaña del panel; `enlace` abre un sitio externo (solo https de sitios esperados).
    `persona=True` dibuja el ícono de perfil junto al título."""
    return {"titulo": str(titulo).replace("**", ""), "destino": destino,
            "detalle": detalle, "etiquetas": [str(e) for e in etiquetas if e],
            "enlace": enlace_seguro(enlace) if enlace else None,
            "etiqueta_enlace": etiqueta_enlace if enlace else None, "persona": bool(persona)}


def boton(destino, etiqueta=None):
    return {"destino": destino, "etiqueta": etiqueta}