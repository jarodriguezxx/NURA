"""Siembra cuentas de prueba en auth_db.public.usuario con hash Argon2id.

Uso: .\\.venv\\Scripts\\python.exe seed_profesionales.py desde backend/

Lee las credenciales de backend/.env (o variables de entorno). Es idempotente:
si el correo ya existe, actualiza nombre, rol y contrasena; si no existe, lo inserta.

demo123 es una credencial publica de demo local y es mas corta que el minimo de
12 caracteres del POST /registro: el script inserta directo a la base, no por API.

El administrador es una cuenta dedicada gestionada por los desarrolladores y no se
crea desde el panel de especialistas.
"""
import os
import sys
from pathlib import Path

import psycopg
from argon2 import PasswordHasher
from psycopg.rows import dict_row

ORIGEN = Path(__file__).resolve().parent
BASE_DEFAULT = "auth_db"

CUENTAS = (
    {"correo": "demo@nura.com", "nombre": "Mariana López", "tipo": "Paciente"},
    {"correo": "nutriologa@nura.com", "nombre": "Andrea Ruiz", "tipo": "Nutrióloga",
     "cedula": "NUT-0001", "telefono": "8115550111", "descripcion": "Nutrióloga clínica en NURA."},
    {"correo": "psicologa@nura.com", "nombre": "Valeria Ortiz", "tipo": "Psicóloga",
     "cedula": "PSY-0001", "telefono": "8115550222", "descripcion": "Psicóloga clínica en NURA."},
)
ADMIN = {"correo": "admin@nura.com", "nombre": "Equipo NURA", "contrasena": "admin123"}
CONTRASENA_PRUEBA = "demo123"  # Credencial publica local; reemplazar por hashes reales antes de produccion.


def cargar_env():
    """Variables de entorno primero; backend/.env como respaldo (sin sobrescribir)."""
    for linea in (ORIGEN / ".env").read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if linea and not linea.startswith("#") and "=" in linea:
            clave, valor = linea.split("=", 1)
            os.environ.setdefault(clave, valor)
    if not os.getenv("DB_PASSWORD"):
        raise SystemExit("Falta DB_PASSWORD: configura backend/.env o las variables de entorno.")


def configuracion():
    return dict(
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=os.getenv("DB_PORT", "5433"),
        user=os.getenv("DB_USER", "admin"),
        password=os.environ["DB_PASSWORD"],
        dbname=os.getenv("DB_NAME", BASE_DEFAULT),
        connect_timeout=5,
        row_factory=dict_row,
    )


def sembrar(password_hash):
    with psycopg.connect(**configuracion()) as conn:
        for cuenta in CUENTAS:
            fila = conn.execute(
                """
        INSERT INTO public.usuario (nombre, correo, contrasena, tipo)
        VALUES (%s, %s, %s, %s)
        ON CONFLICT (correo) DO UPDATE
            SET nombre = EXCLUDED.nombre,
                tipo = EXCLUDED.tipo,
                contrasena = EXCLUDED.contrasena
        RETURNING correo, tipo,
                  (xmax = 0) AS nuevo
        """,
                (cuenta["nombre"], cuenta["correo"].strip().lower(), password_hash, cuenta["tipo"]),
            ).fetchone()
            estado = "insertada" if fila["nuevo"] else "actualizada"
            print(f"  cuenta {estado}: {fila['correo']} ({fila['tipo']})")
            if "cedula" in cuenta:
                conn.execute(
                    """
        INSERT INTO public.especialistas (id_usuario, cedula_profesional, telefono, descripcion, estado)
        SELECT u.id_usuario, %s, %s, %s, true
        FROM public.usuario u
        WHERE lower(u.correo) = %s
        ON CONFLICT (id_usuario) DO UPDATE
            SET cedula_profesional = EXCLUDED.cedula_profesional,
                telefono = EXCLUDED.telefono,
                descripcion = EXCLUDED.descripcion,
                estado = EXCLUDED.estado
        """,
                    (cuenta["cedula"], cuenta.get("telefono") or "", cuenta.get("descripcion") or "", cuenta["correo"].strip().lower()),
                )
        conn.commit()
        conn.execute(
            """
        INSERT INTO public.admins (nombre, correo, contrasena)
        VALUES (%s, %s, %s)
        ON CONFLICT (correo) DO UPDATE
            SET nombre = EXCLUDED.nombre,
                contrasena = EXCLUDED.contrasena
        """,
            (ADMIN["nombre"], ADMIN["correo"].strip().lower(), PasswordHasher().hash(ADMIN["contrasena"])),
        )
        conn.commit()


def main():
    cargar_env()
    sembrar(PasswordHasher().hash(CONTRASENA_PRUEBA))
    print(f"Contraseña de prueba para las cuentas: {CONTRASENA_PRUEBA}")
    print("Credencial de administrador (gestionada por desarrolladores): " + ADMIN["correo"] + " / " + ADMIN["contrasena"])
    print("Recuerda: credencial de demo local; no producir en entornos reales.")


if __name__ == "__main__":
    try:
        main()
    except psycopg.OperationalError as error:
        print(f"No se pudo conectar a PostgreSQL: revisa el contenedor y backend/.env. Detalle: {error}", file=sys.stderr)
        raise SystemExit(1)
