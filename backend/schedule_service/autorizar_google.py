"""CLI local para consentir y verificar Calendar sin crear reuniones."""
import argparse
from pathlib import Path
import sys

from app.google_calendar_auth import (GoogleSetupError, autorizar_cuenta, cargar_token,
                                       guardar_token, ruta_privada, verificar_calendario)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--credenciales", type=Path, help="JSON de cliente OAuth de escritorio fuera del repositorio")
    parser.add_argument("--token", required=True, type=Path, help="Archivo privado de autorización fuera del repositorio")
    parser.add_argument("--espera", type=int, default=600, help="Segundos para completar el consentimiento (60 a 900; defecto 600)")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--comprobar", action="store_true", help="Verificar un token existente sin abrir consentimiento ni crear eventos")
    mode.add_argument("--reautorizar", action="store_true", help="Reemplazar expresamente un token después de autorizar otra vez")
    args = parser.parse_args(argv)
    try:
        if not 60 <= args.espera <= 900:
            raise GoogleSetupError("El tiempo de espera debe estar entre 60 y 900 segundos.")
        output = ruta_privada(args.token)
        if args.comprobar:
            credentials = cargar_token(output)
            verificar_calendario(credentials)
            print("OK: autorización vigente y calendario compatible con Meet. No se crearon eventos.")
        else:
            if args.credenciales is None:
                raise GoogleSetupError("Indica --credenciales con el JSON del cliente de escritorio.")
            source = ruta_privada(args.credenciales)
            if source == output:
                raise GoogleSetupError("El token y el cliente OAuth deben ser archivos distintos.")
            if output.exists() and not args.reautorizar:
                raise GoogleSetupError("Ya existe un token. Usa --comprobar o --reautorizar.")
            print("Se abrirá Google: elige la cuenta organizadora de prueba y revisa los dos permisos de Calendar.")
            credentials = autorizar_cuenta(source, espera=args.espera)
            verificar_calendario(credentials)
            guardar_token(output, credentials, reemplazar=args.reautorizar)
            print("OK: token privado guardado y calendario compatible con Meet. No se crearon eventos.")
        return 0
    except GoogleSetupError as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    except Exception:
        print("ERROR: no se pudo completar la configuración de Google. No compartas tokens ni el archivo OAuth.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
