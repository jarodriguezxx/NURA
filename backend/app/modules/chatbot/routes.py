"""Asistente Flor de higo: POST /api/v1/chat.

Flujo: token -> usuario y rol desde la base (nunca desde React) -> intención -> permiso
del rol -> consulta fija y parametrizada -> respuesta construida con los datos recuperados.
La respuesta puede traer tarjetas y botones de navegación; llevan un destino lógico, nunca un enlace.
"""
import logging
import os

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from app.modules.autenticacion.service import security
from app.modules.talleres.service import _cuenta

from .ia import clasificar as clasificar_con_ia
from .intenciones import INTENCIONES, ROLES_CHAT, detectar_intencion, normalizar

logger = logging.getLogger("nura.chatbot")
router = APIRouter(prefix="/api/v1/chat", tags=["Asistente"])

# Lo que no se reconoce (o no tiene que ver con Flor de higo) recibe siempre esta respuesta.
MENSAJE_NO_ENTENDI = ("No tengo una respuesta para eso. Solo puedo ayudarte con temas de **Flor de higo**: ")


class ChatRequest(BaseModel):
    pregunta: str = Field(min_length=1, max_length=500)
    zona_horaria: str | None = Field(default=None, max_length=100)  # zona del navegador, para hoy/mañana


class Tarjeta(BaseModel):
    titulo: str
    destino: str | None = None
    detalle: str | None = None
    etiquetas: list[str] = []
    enlace: str | None = None          # sitio externo (Meet, Facebook): solo https, validado en el backend
    etiqueta_enlace: str | None = None
    persona: bool = False              # dibuja el ícono de perfil


class Boton(BaseModel):
    destino: str
    etiqueta: str | None = None


class ChatResponse(BaseModel):
    respuesta: str
    intencion: str | None = None
    encontrado: bool = False
    tarjetas: list[Tarjeta] = []
    botones: list[Boton] = []


@router.post("", response_model=ChatResponse)
def preguntar(datos: ChatRequest, response: Response, credentials=Depends(security)):
    response.headers["Cache-Control"] = "no-store"
    pregunta = datos.pregunta.strip()
    if not pregunta:
        raise HTTPException(422, "Escribe una pregunta.")
    if credentials is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})

    # El modo demo no tiene base de datos: no hay de dónde sacar información real.
    if os.getenv("AUTH_MODE", "postgres").strip().lower() == "demo":
        return ChatResponse(respuesta="El asistente consulta la base de datos de Flor de higo y el modo demo no la usa.")

    cuenta = _cuenta(credentials)  # usuario y rol salen de la base, con el token validado
    rol = normalizar(str(cuenta["tipo"]).strip())
    if rol not in ROLES_CHAT:
        raise HTTPException(403, "El asistente todavía no está disponible para tu tipo de cuenta.")

    nombre = detectar_intencion(pregunta)
    via = "palabras"
    if nombre is None:
        # Respaldo: solo aquí sale la pregunta hacia la IA, que únicamente puede elegir una intención
        # de INTENCIONES. Sin GEMINI_API_KEY devuelve None y se responde «no puedo» como antes.
        nombre = clasificar_con_ia(pregunta, INTENCIONES, cuenta["id_usuario"])
        via = "ia"

    intencion = INTENCIONES.get(nombre) if nombre else None
    if intencion is None:  # sin intención, o un nombre que no está en la lista cerrada

        return ChatResponse(respuesta=MENSAJE_NO_ENTENDI)

    if rol not in intencion["roles"]:
        return ChatResponse(respuesta="No tienes permisos para consultar esa información.", intencion=nombre)

    # El token se reenvía tal cual al servicio de agenda, que decide qué citas son de esta persona.
    contexto = {"token": credentials.credentials, "zona": datos.zona_horaria}
    resultado = intencion["ejecutar"](cuenta, normalizar(pregunta), contexto)
    # Se registra quién y qué intención; no el texto de la pregunta, que puede traer datos personales.
    logger.info("chat usuario=%s rol=%s intencion=%s via=%s encontrado=%s", cuenta["id_usuario"], rol, nombre, via, resultado.encontrado)
    return ChatResponse(
        respuesta=resultado.texto, intencion=nombre, encontrado=resultado.encontrado,
        tarjetas=[Tarjeta(**item) for item in resultado.tarjetas],
        botones=[Boton(**item) for item in resultado.botones],
    )