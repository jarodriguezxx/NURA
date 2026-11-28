"""Utilidades de texto compartidas por las intenciones del asistente."""
import unicodedata


def normalizar(texto):
    """Minúsculas y sin acentos, para comparar sin depender de cómo escribió la persona."""
    descompuesto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in descompuesto if not unicodedata.combining(c))