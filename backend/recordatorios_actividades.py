"""Send due course and workshop reminders. With no arguments, simulate."""
import argparse
from email.message import EmailMessage
from email.utils import formataddr, formatdate
import hashlib
import smtplib
import ssl
from html import escape
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from fastapi import HTTPException
import psycopg
from email_validator import EmailNotValidError, validate_email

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
  AND (%(incluir_registro)s OR NOT EXISTS (
      SELECT 1 FROM public.taller_recordatorio r
      WHERE r.id_taller = s.id_taller AND r.id_paciente = i.id_paciente AND r.inicio = s.inicio
  ))
ORDER BY s.inicio, s.id_taller, i.id_paciente
"""


def candidatos(conn, taller=None, paciente=None, inicio=None, incluir_registro=False):
    return conn.execute(CANDIDATOS, {
        "taller": taller, "paciente": paciente, "inicio": inicio, "incluir_registro": incluir_registro,
    }).fetchall()


def mensaje(sesion, remitente, sitio):
    inicio = sesion["inicio"].astimezone(ZONA)
    horario = inicio.strftime("%d/%m/%Y a las %H:%M") + " (UTC Pacífico (Mazatlán))"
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



def enviar_gmail(contenido, usuario, password, identificador):
    correo = EmailMessage()
    correo["From"] = formataddr(("NURA", usuario))
    correo["To"] = ", ".join(contenido["to"])
    correo["Subject"] = contenido["subject"]
    correo["Date"] = formatdate(localtime=False, usegmt=True)
    correo["Message-ID"] = f"<{identificador}@gmail.com>"
    correo.set_content(contenido["text"])
    correo.add_alternative(contenido["html"], subtype="html")
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.login(usuario, password)
        smtp.send_message(correo)


def bloquear_inscripcion(conn, taller, paciente):
    conn.execute("SELECT 1 FROM public.taller WHERE id_taller = %s FOR UPDATE", (taller,))
    conn.execute(
        "SELECT 1 FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s FOR UPDATE",
        (taller, paciente),
    )


def enviar_pendientes(pendientes, entregar):
    enviados = errores = 0
    for sesion in pendientes:
        taller, paciente, inicio = sesion["id_taller"], sesion["id_paciente"], sesion["inicio"]
        try:
            # Persistir antes de SMTP evita repetir un correo si se corta la conexión
            # después de aceptarlo Gmail. Un resultado incierto requiere revisión manual.
            with connection() as conn:
                bloquear_inscripcion(conn, taller, paciente)
                if not candidatos(conn, taller, paciente, inicio):
                    continue
                conn.execute(
                    """INSERT INTO public.taller_recordatorio
                       (id_taller, id_paciente, inicio, estado, enviado_en)
                       VALUES (%s, %s, %s, 'revision', NULL)""", (taller, paciente, inicio),
                )
            with connection() as conn:
                bloquear_inscripcion(conn, taller, paciente)
                vigentes = candidatos(conn, taller, paciente, inicio, incluir_registro=True)
                if not vigentes:
                    conn.execute(
                        """UPDATE public.taller_recordatorio SET estado='omitido'
                           WHERE id_taller=%s AND id_paciente=%s AND inicio=%s""", (taller, paciente, inicio),
                    )
                    continue
                entregar(vigentes[0])
                conn.execute(
                    """UPDATE public.taller_recordatorio SET estado='enviado', enviado_en=now()
                       WHERE id_taller=%s AND id_paciente=%s AND inicio=%s""", (taller, paciente, inicio),
                )
            enviados += 1
        except (OSError, HTTPException, smtplib.SMTPException, psycopg.Error, ValueError) as error:
            errores += 1
            print(f"Actividad {taller}: envío pendiente de revisión ({type(error).__name__}).")
    return enviados, errores


def configuracion():
    proveedor = os.getenv("NURA_RECORDATORIOS_PROVEEDOR", "gmail" if os.getenv("GMAIL_USER") else "resend").strip()
    usuario = os.getenv("GMAIL_USER", "").strip()
    password = "".join(os.getenv("GMAIL_APP_PASSWORD", "").split())
    key = os.getenv("RESEND_API_KEY", "").strip()
    remitente = usuario if proveedor == "gmail" else os.getenv("NURA_RECORDATORIOS_REMITENTE", "").strip()
    sitio = os.getenv("NURA_RECORDATORIOS_URL", "").strip().rstrip("/")
    url = urlsplit(sitio)
    local = url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1")
    if not sitio or (url.scheme != "https" and not local) or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
        raise ValueError("Configura NURA_RECORDATORIOS_URL con el origen HTTPS de NURA o su dirección localhost para pruebas.")
    if proveedor == "gmail":
        try:
            validate_email(usuario, check_deliverability=False)
        except EmailNotValidError:
            raise ValueError("Configura GMAIL_USER con una dirección de correo válida.") from None
        if not password:
            raise ValueError("Falta GMAIL_APP_PASSWORD en el archivo privado backend/.env.")
    elif proveedor != "resend" or not key or not remitente:
        raise ValueError("Configura el proveedor gmail o resend y sus credenciales.")
    return proveedor, usuario, password, key, remitente, sitio


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modo = parser.add_mutually_exclusive_group()
    modo.add_argument("--enviar", action="store_true", help="Envía recordatorios pendientes.")
    modo.add_argument("--prueba", metavar="CORREO", help="Envía un único correo de prueba mediante Gmail.")
    args = parser.parse_args(argv)
    load_dotenv(Path(__file__).with_name(".env"))
    if args.enviar or args.prueba:
        try:
            proveedor, usuario, password, key, remitente, sitio = configuracion()
        except ValueError as error:
            parser.error(str(error))
    if args.prueba:
        if proveedor != "gmail":
            parser.error("La prueba directa requiere NURA_RECORDATORIOS_PROVEEDOR=gmail.")
        try:
            destinatario = validate_email(args.prueba, check_deliverability=False).normalized
            contenido = {
                "to": [destinatario], "subject": "Prueba de notificaciones de NURA",
                "text": "La conexión de correo de NURA funciona. Este es un mensaje de prueba.",
                "html": '<div lang="es"><p>La conexión de correo de <strong>NURA</strong> funciona.</p><p>Este es un mensaje de prueba.</p></div>',
            }
            enviar_gmail(contenido, usuario, password, hashlib.sha256(os.urandom(32)).hexdigest())
        except (OSError, smtplib.SMTPException, ValueError) as error:
            print(f"No se pudo confirmar el envío de prueba ({type(error).__name__}).")
            return 1
        print("OK: Gmail aceptó el mensaje de prueba. Comprueba la bandeja de entrada y spam.")
        return 0
    try:
        with connection() as conn:
            pendientes = candidatos(conn)
            revision = conn.execute("SELECT count(*) AS total FROM public.taller_recordatorio WHERE estado='revision'").fetchone()["total"]
        if not args.enviar:
            print(f"Simulación: {len(pendientes)} recordatorios pendientes. No se enviaron correos.")
            print(f"Envíos que requieren revisión manual: {revision}.")
            for sesion in pendientes:
                inicio = sesion["inicio"].astimezone(ZONA).strftime("%d/%m/%Y %H:%M")
                print(f"Actividad {sesion['id_taller']} · {inicio} · {sesion['modalidad']}")
            return 0

        def entregar(sesion):
            if proveedor == "gmail":
                clave = f"nura-actividad-{sesion['id_taller']}-{sesion['id_paciente']}-{int(sesion['inicio'].timestamp())}"
                enviar_gmail(mensaje(sesion, remitente, sitio), usuario, password, clave)
            else:
                enviar(sesion, key, remitente, sitio)

        enviados, errores = enviar_pendientes(pendientes, entregar)
        print(f"Enviados: {enviados}. Errores: {errores}. Revisión previa: {revision}.")
        return int(bool(errores or revision))
    except (OSError, HTTPException, psycopg.Error) as error:
        print(f"No se pudieron consultar los recordatorios ({type(error).__name__}). Revisa la conexión y la migración 022_recordatorios_gmail.sql.")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
