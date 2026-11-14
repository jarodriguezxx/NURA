"""Send due course and workshop reminders. With no arguments, simulate."""
import argparse
from html import escape
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from fastapi import HTTPException

from app.modules.talleres.database import connection

ZONA = ZoneInfo("America/Mazatlan")
CANDIDATOS = """
WITH sesiones AS (
    SELECT t.id_taller, t.nombre, agenda.modalidad,
           (agenda.fecha + agenda.hora) AT TIME ZONE 'America/Mazatlan' AS inicio
    FROM public.taller t
    CROSS JOIN LATERAL (
        SELECT s.fecha, s.hora, s.modalidad
        FROM jsonb_to_recordset(t.calendario) AS s(fecha date, hora time, modalidad text)
        UNION ALL
        SELECT t.fecha_inicio, t.hora_inicio, t.modalidad
        WHERE t.calendario = '[]'::jsonb
          AND t.modalidad IN ('En línea', 'Presencial')
          AND coalesce(t.numero_sesiones, 1) = 1
          AND (t.fecha_fin IS NULL OR t.fecha_fin = t.fecha_inicio)
    ) agenda
    WHERE t.estado = 'Publicado' AND t.tipo_programa IN ('Curso', 'Taller')
      AND (%(taller)s::bigint IS NULL OR t.id_taller = %(taller)s)
)
SELECT s.*, i.id_paciente, u.correo
FROM sesiones s
JOIN public.taller_inscripcion i ON i.id_taller = s.id_taller AND i.estado = 'Aceptada'
JOIN public.usuario u ON u.id_usuario = i.id_paciente AND lower(u.tipo) = 'paciente'
WHERE s.inicio > statement_timestamp()
  AND s.inicio <= statement_timestamp() + interval '24 hours'
  AND (%(paciente)s::bigint IS NULL OR i.id_paciente = %(paciente)s)
  AND (%(inicio)s::timestamptz IS NULL OR s.inicio = %(inicio)s)
  AND NOT EXISTS (
      SELECT 1 FROM public.taller_recordatorio r
      WHERE r.id_taller = s.id_taller AND r.id_paciente = i.id_paciente AND r.inicio = s.inicio
  )
ORDER BY s.inicio, s.id_taller, i.id_paciente
"""


def candidatos(conn, taller=None, paciente=None, inicio=None):
    return conn.execute(CANDIDATOS, {"taller": taller, "paciente": paciente, "inicio": inicio}).fetchall()


def mensaje(sesion, remitente, sitio):
    inicio = sesion["inicio"].astimezone(ZONA)
    horario = inicio.strftime("%d/%m/%Y a las %H:%M") + " (hora de Mazatlán)"
    enlace = f"{sitio}/mi-espacio?actividad={sesion['id_taller']}"
    return {
        "from": remitente, "to": [sesion["correo"]], "subject": "Recordatorio de tu próxima sesión en NURA",
        "text": f"Tu sesión de {sesion['nombre']} es el {horario}.\nModalidad: {sesion['modalidad']}.\nVer en NURA: {enlace}",
        "html": f'<div lang="es"><p>Tu sesión de <strong>{escape(sesion["nombre"])}</strong> es el {horario}.</p>'
                f'<p>Modalidad: {escape(sesion["modalidad"])}.</p><p><a style="display:inline-block;background:#581e4b;color:#fff;padding:12px 18px;border-radius:8px" href="{escape(enlace)}">Ver en NURA</a></p></div>',
    }


def enviar(sesion, api_key, remitente, sitio):
    inicio = int(sesion["inicio"].timestamp())
    clave = f"nura-actividad-{sesion['id_taller']}-{sesion['id_paciente']}-{inicio}"
    request = Request(
        "https://api.resend.com/emails", method="POST",
        data=json.dumps(mensaje(sesion, remitente, sitio)).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Idempotency-Key": clave,
            "User-Agent": "NURA-Recordatorios/1.0",
        },
    )
    with urlopen(request, timeout=10):
        pass


def enviar_pendientes(pendientes, entregar):
    enviados = errores = 0
    for sesion in pendientes:
        taller, paciente, inicio = sesion["id_taller"], sesion["id_paciente"], sesion["inicio"]
        try:
            with connection() as conn:
                # Serializa con ediciones de la actividad y con otros procesos de envío.
                conn.execute("SELECT 1 FROM public.taller WHERE id_taller = %s FOR UPDATE", (taller,))
                conn.execute(
                    "SELECT 1 FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s FOR UPDATE",
                    (taller, paciente),
                )
                vigentes = candidatos(conn, taller, paciente, inicio)
                if not vigentes:
                    continue
                entregar(vigentes[0])
                conn.execute(
                    "INSERT INTO public.taller_recordatorio (id_taller, id_paciente, inicio) VALUES (%s, %s, %s)",
                    (taller, paciente, inicio),
                )
            enviados += 1
        except (OSError, HTTPException) as error:
            errores += 1
            codigo = getattr(error, "code", None)
            print(f"Fallo de envío para actividad {taller} ({codigo or type(error).__name__}).")
    return enviados, errores


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--enviar", action="store_true", help="Envía los correos pendientes mediante Resend.")
    args = parser.parse_args()
    load_dotenv(Path(__file__).with_name(".env"))
    if args.enviar:
        key = os.getenv("RESEND_API_KEY", "").strip()
        remitente = os.getenv("NURA_RECORDATORIOS_REMITENTE", "").strip()
        sitio = os.getenv("NURA_RECORDATORIOS_URL", "").strip().rstrip("/")
        url = urlsplit(sitio)
        if not key or not remitente or url.scheme != "https" or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
            parser.error("Configura la clave, el remitente y el origen HTTPS de NURA en backend/.env.")
    with connection() as conn:
        pendientes = candidatos(conn)
    if not args.enviar:
        print(f"Simulación: {len(pendientes)} recordatorios pendientes. No se enviaron correos.")
        for sesion in pendientes:
            inicio = sesion["inicio"].astimezone(ZONA).strftime("%d/%m/%Y %H:%M")
            print(f"Actividad {sesion['id_taller']} · {inicio} · {sesion['modalidad']}")
        return 0
    enviados, errores = enviar_pendientes(pendientes, lambda sesion: enviar(sesion, key, remitente, sitio))
    print(f"Enviados: {enviados}. Errores: {errores}.")
    return int(bool(errores))


if __name__ == "__main__":
    raise SystemExit(main())
