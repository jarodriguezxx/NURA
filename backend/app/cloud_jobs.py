"""Tareas HTTP privadas para Vercel Schedules; no incluyen datos personales."""
import os
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
import recordatorios_actividades as recordatorios

router = APIRouter(prefix="/internal", tags=["Tareas privadas"])


def autorizar_tarea(request: Request):
    secret = os.getenv("CRON_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503, "Las tareas automaticas no estan configuradas.")
    expected = "Bearer " + secret
    if not secrets.compare_digest(request.headers.get("authorization", ""), expected):
        raise HTTPException(401, "No autorizado.")


@router.get("/recordatorios", dependencies=[Depends(autorizar_tarea)])
def procesar_recordatorios(simular: bool = False):
    with recordatorios.connection() as conn:
        pendientes = recordatorios.candidatos(conn)
        revision = conn.execute("SELECT count(*) AS total FROM public.taller_recordatorio WHERE estado='revision'").fetchone()["total"]
    lote = pendientes[:10]
    if simular or os.getenv("NURA_CLOUD_JOBS_MODE", "simulation") != "enabled":
        return {"pendientes": len(pendientes), "lote": len(lote), "revision": revision, "simulacion": True}
    try:
        proveedor, usuario, password, key, remitente, sitio = recordatorios.configuracion()
    except ValueError:
        raise HTTPException(503, "Revisa la configuracion privada de correo.") from None

    def entregar(sesion):
        if proveedor == "gmail":
            identificador = f"nura-actividad-{sesion['id_taller']}-{sesion['id_paciente']}-{int(sesion['inicio'].timestamp())}"
            recordatorios.enviar_gmail(recordatorios.mensaje(sesion, remitente, sitio), usuario, password, identificador)
        else:
            recordatorios.enviar(sesion, key, remitente, sitio)

    enviados, errores = recordatorios.enviar_pendientes(lote, entregar)
    return {"enviados": enviados, "errores": errores, "revision": revision, "pendientes_restantes": max(0, len(pendientes) - len(lote))}


@router.get('/calendarios', dependencies=[Depends(autorizar_tarea)])
def procesar_calendarios(simular: bool = False):
    from app.modules.calendario.google_calendar import sync_batch
    return sync_batch(simular or os.getenv('NURA_CLOUD_JOBS_MODE', 'simulation') != 'enabled')
