"""Asistente conversacional de Flor de higo."""
import logging

# uvicorn solo muestra los registros de nivel WARNING o superior de los módulos propios. El chat
# registra quién consulta y por qué vía (palabras clave o IA), así que se le da su propio
# manejador para que esas líneas aparezcan en la terminal. Nunca se registra el texto de la pregunta.
_registro = logging.getLogger("nura.chatbot")
if not _registro.handlers:
    _manejador = logging.StreamHandler()
    _manejador.setFormatter(logging.Formatter("%(levelname)s:     [chat] %(message)s"))
    _registro.addHandler(_manejador)
    _registro.setLevel(logging.INFO)
    _registro.propagate = False