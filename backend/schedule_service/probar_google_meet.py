"""Prueba explícita con Google real; conserva un informe privado para reintentos."""
import argparse
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
import sys
import time
from uuid import UUID, uuid4
import webbrowser

from app.google_calendar_auth import GoogleSetupError, guardar_json_privado, leer_json_privado, ruta_privada
from app.google_meet import GoogleMeetClient, GoogleMeetError


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--token", required=True)
    parser.add_argument("--informe", required=True, help="JSON privado fuera del repositorio; conservarlo para reintentar")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--crear", action="store_true", help="Crear una prueba sin invitados, mañana durante 30 minutos")
    mode.add_argument("--comprobar", action="store_true", help="Consultar la prueba existente sin crear otra")
    mode.add_argument("--eliminar", action="store_true", help="Eliminar solo el evento identificado y marcado como prueba")
    parser.add_argument("--abrir", action="store_true", help="Abrir el Meet verificado en el navegador; no se une automáticamente")
    args = parser.parse_args(argv)
    try:
        token_path, report_path = ruta_privada(args.token), ruta_privada(args.informe)
        if token_path == report_path or (args.abrir and args.eliminar):
            raise GoogleMeetError("Revisa las rutas privadas y las opciones de la prueba.")
        if report_path.exists():
            report = leer_json_privado(report_path)
        elif args.crear:
            inicio = (datetime.now(timezone.utc) + timedelta(days=1)).replace(minute=0, second=0, microsecond=0)
            report = {"tipo": "prueba_google_meet", "reserva_id": str(uuid4()), "inicio": inicio.isoformat(),
                      "fin": (inicio + timedelta(minutes=30)).isoformat(), "estado": "preparada"}
            guardar_json_privado(report_path, report)
        else:
            raise GoogleMeetError("Falta el informe de la prueba existente.")
        if report.get("tipo") != "prueba_google_meet":
            raise GoogleMeetError("El informe no corresponde a una prueba de NURA.")
        key = UUID(report["reserva_id"])
        inicio, fin = datetime.fromisoformat(report["inicio"]), datetime.fromisoformat(report["fin"])
        if report.get("estado") == "eliminada":
            raise GoogleMeetError("Esta prueba ya fue eliminada; no se recreará con el mismo identificador.")
        with GoogleMeetClient.desde_token(token_path) as client:
            if args.eliminar:
                client.eliminar_prueba(key, inicio, fin)
                report.pop("enlace", None)
                report["estado"] = "eliminada"
            else:
                result = client.crear(key, inicio, fin, prueba=True) if args.crear else client.consultar(key, inicio, fin, prueba=True)
                for _ in range(10):
                    if result.estado != "pendiente":
                        break
                    time.sleep(1)
                    result = client.consultar(key, inicio, fin, prueba=True)
                report.update(asdict(result))
            guardar_json_privado(report_path, report, reemplazar=True)
        print(f"Prueba Google: {report['estado']}. Detalles en el informe privado; no se imprimen enlaces ni credenciales.")
        if args.abrir and report.get("estado") == "lista":
            webbrowser.open(report["enlace"], new=1)
        return 0 if report["estado"] in ("lista", "eliminada") else 2
    except (GoogleSetupError, GoogleMeetError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    except Exception:
        print("ERROR: no se completó la prueba; conserva el informe privado para revisar o reintentar sin duplicados.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
