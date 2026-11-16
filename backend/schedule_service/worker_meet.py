"""Procesa la preparación de Meet y la cola de retiro de eventos."""
import argparse
import asyncio
import os
from pathlib import Path
import sys

from dotenv import load_dotenv

from app.database import AsyncSessionLocal
from app.google_calendar_auth import GoogleSetupError
from app.google_meet import GoogleMeetClient, GoogleMeetError
from app.meet_queue import ejecutar_pasada
from app.retiros_meet import ejecutar_pasada as ejecutar_retiros


async def bucle(cliente, intervalo, una_vez):
    while True:
        resumen = await ejecutar_pasada(AsyncSessionLocal, cliente)
        print("Meet: revisadas={revisadas} confirmadas={confirmadas} "
              "canceladas={canceladas} reintentos={reintentos}".format(**resumen), flush=True)
        retiros = await ejecutar_retiros(AsyncSessionLocal, cliente)
        print("Retiros: revisados={revisados} retirados={retirados} "
              "pendientes={pendientes} lease_perdido={lease_perdido}".format(**retiros), flush=True)
        if una_vez:
            return
        await asyncio.sleep(intervalo)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--token", help="Ruta privada al token OAuth; por defecto GOOGLE_MEET_TOKEN")
    parser.add_argument("--una-vez", action="store_true", help="Procesar un lote y salir")
    parser.add_argument("--intervalo", type=int, default=20, help="Segundos entre pasadas")
    args = parser.parse_args(argv)
    if args.intervalo < 1:
        parser.error("--intervalo debe ser positivo.")
    load_dotenv(Path(__file__).resolve().parent / ".env")
    token = args.token or os.getenv("GOOGLE_MEET_TOKEN")
    if not token:
        print("ERROR: configura GOOGLE_MEET_TOKEN con la ruta privada del token.", file=sys.stderr)
        return 1
    try:
        with GoogleMeetClient.desde_token(token) as cliente:
            asyncio.run(bucle(cliente, args.intervalo, args.una_vez))
    except (GoogleSetupError, GoogleMeetError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
