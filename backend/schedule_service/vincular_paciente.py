"""Diagnostica o crea explícitamente un vínculo de paciente; no modifica cuentas."""
import argparse
import os
from pathlib import Path
import sys

from dotenv import load_dotenv
import psycopg

from app.patient_provisioning import PatientProvisioningError, vincular_paciente


def conexion(database):
    return psycopg.connect(host=os.getenv("DB_HOST", "localhost"), port=os.getenv("DB_PORT", "5433"),
                           user=os.getenv("DB_USER", "admin"), password=os.getenv("DB_PASSWORD"),
                           dbname=database, connect_timeout=5,
                           options="-c statement_timeout=15000 -c lock_timeout=5000")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--id-usuario", required=True, type=int)
    parser.add_argument("--aplicar", action="store_true", help="Crear el registro solo si no existe un vínculo")
    args = parser.parse_args(argv)
    load_dotenv(Path(__file__).resolve().parent / ".env")
    try:
        # Commit del vínculo antes de soltar el bloqueo compartido de la cuenta.
        with conexion(os.getenv("AUTH_DB_NAME", "auth_db")) as auth:
            with conexion(os.getenv("PATIENTS_DB_NAME", "patients_db")) as patients:
                status = vincular_paciente(auth, patients, args.id_usuario, aplicar=args.aplicar)
        messages = {"vinculado": "Ya existe un vínculo único; no se modificó.",
                    "sin_vinculo": "Diagnóstico: sin vínculo. No se escribió nada; usar --aplicar tras revisar el destino y la migración 006.",
                    "creado": "Vínculo de paciente creado explícitamente."}
        print(messages[status])
        return 0
    except PatientProvisioningError as error:
        print(f"ERROR: {error}", file=sys.stderr)
    except (psycopg.Error, OSError, ValueError):
        print("ERROR: no se confirmó el vínculo. Revisa configuración, esquema y conectividad; vuelve a diagnosticar antes de reintentar.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
