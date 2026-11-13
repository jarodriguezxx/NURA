"""Procesa vencimientos y cambios de franja pendientes, por lotes."""
import argparse
import asyncio
import sys

from sqlalchemy.exc import SQLAlchemyError

from app.database import AsyncSessionLocal
from app.solicitudes_expiracion import ejecutar_pasada, ejecutar_pasada_pagos
from app.cambios_franja_worker import ejecutar_pasada as revisar_cambios


async def bucle(intervalo, una_vez):
    while True:
        vencidas = await ejecutar_pasada(AsyncSessionLocal)
        print(f"Solicitudes vencidas: {len(vencidas)}", flush=True)
        pagos_vencidos = await ejecutar_pasada_pagos(AsyncSessionLocal)
        print(f"Reservas de pago vencidas: {len(pagos_vencidos)}", flush=True)
        cambios = await revisar_cambios(AsyncSessionLocal)
        print("Cambios de franja: aplicados={aplicados} descartados={descartados} "
              "revision={revision} pendientes={pendientes} limpiezas={limpiezas}".format(**cambios), flush=True)
        if una_vez:
            return
        await asyncio.sleep(intervalo)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--una-vez", action="store_true", help="Procesar un lote y salir")
    parser.add_argument("--intervalo", type=int, default=20, help="Segundos entre pasadas")
    args = parser.parse_args(argv)
    if args.intervalo < 1:
        parser.error("--intervalo debe ser positivo.")
    try:
        asyncio.run(bucle(args.intervalo, args.una_vez))
    except (SQLAlchemyError, OSError):
        print("ERROR: no se pudieron procesar las solicitudes; revisar base y migración.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
