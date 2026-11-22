"""Procesamiento finito y autenticado de Meet y vencimientos en la nube."""
import os
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.database import AsyncSessionLocal
from app.avisos import procesar as procesar_avisos
from app.google_calendar_auth import GoogleSetupError
from app.google_meet import GoogleMeetClient, GoogleMeetError
from app.meet_queue import ejecutar_pasada as preparar_meet
from app.retiros_meet import ejecutar_pasada as retirar_meet
from app.solicitudes_expiracion import ejecutar_pasada as vencer_solicitudes, ejecutar_pasada_pagos
from app.cambios_franja_worker import ejecutar_pasada as revisar_cambios

router = APIRouter(prefix="/internal", tags=["Tareas privadas"])


def autorizar_tarea(request: Request):
    secret = os.getenv("CRON_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503, "Las tareas automaticas no estan configuradas.")
    if not secrets.compare_digest(request.headers.get("authorization", ""), "Bearer " + secret):
        raise HTTPException(401, "No autorizado.")


@router.get("/agenda", dependencies=[Depends(autorizar_tarea)])
async def procesar_agenda(simular: bool = False):
    if simular or os.getenv("NURA_CLOUD_JOBS_MODE", "simulation") != "enabled":
        async with AsyncSessionLocal() as db:
            pendientes = (await db.execute(text("SELECT count(*) FROM public.cita WHERE estado='preparando'"))).scalar_one()
        return {"meet_pendientes": pendientes, "simulacion": True}
    try:
        avisos = await procesar_avisos()
    except (ValueError, SQLAlchemyError, OSError):
        avisos = {'no_disponible': True}
    try:
        cliente = GoogleMeetClient.desde_entorno()
    except (GoogleSetupError, GoogleMeetError):
        raise HTTPException(503, "Revisa la autorizacion privada de Calendar.") from None
    try:
        with cliente:
            vencidas = await vencer_solicitudes(AsyncSessionLocal)
            pagos = await ejecutar_pasada_pagos(AsyncSessionLocal)
            cambios = await revisar_cambios(AsyncSessionLocal)
            meet = await preparar_meet(AsyncSessionLocal, cliente)
            retiros = await retirar_meet(AsyncSessionLocal, cliente)
    except (GoogleSetupError, GoogleMeetError):
        raise HTTPException(503, "Google no confirmo el procesamiento; se conserva la cola para revisar.") from None
    return {"avisos": avisos, "solicitudes_vencidas": len(vencidas), "pagos_vencidos": len(pagos), "cambios": cambios, "meet": meet, "retiros": retiros}
