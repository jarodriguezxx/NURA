"""Integration test. Requires an isolated DB_NAME=nura_auth_test_*; never uses auth_db."""
import json
import os
import secrets
import socket
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import jwt
import psycopg
from argon2 import PasswordHasher
from psycopg.rows import dict_row


def run():
    assert os.environ.get("DB_NAME", "").startswith("nura_auth_test_"), "Use a separate temporary test database"
    key = secrets.token_urlsafe(48)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**os.environ, "AUTH_MODE": "postgres", "JWT_SECRET": key}
    server = None

    def call(path, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(f"http://127.0.0.1:{port}" + path,
                      data=json.dumps(body).encode() if body is not None else None, headers=headers)
        try:
            response = urlopen(req, timeout=15)
        except HTTPError as error:
            response = error
        with response:
            return response.status, json.loads(response.read())

    def start(overrides=None):
        process = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", str(port)],
            cwd=Path(__file__).parent, env={**env, **(overrides or {})},
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                if call("/health")[0] == 200:
                    return process
            except (URLError, ConnectionError):
                pass
            if process.poll() is not None:
                raise RuntimeError("Backend failed to start")
            time.sleep(.1)
        process.terminate()
        process.wait(5)
        raise RuntimeError("Backend startup timeout")

    def connect():
        return psycopg.connect(host=env["DB_HOST"], port=env["DB_PORT"], dbname=env["DB_NAME"],
                               user=env["DB_USER"], password=env["DB_PASSWORD"])

    try:
        server = start()
        password = secrets.token_urlsafe(24)
        account = {"nombre": "Paciente de prueba", "correo": "prueba@example.com", "password": password}
        assert call("/registro", {**account, "password": "corta"})[0] == 422
        assert call("/registro", {**account, "nombre": "  "})[0] == 422
        assert call("/registro", {**account, "correo": "sin-arroba"})[0] == 422
        assert call("/registro", {**account, "tipo": "Psicóloga"})[0] == 422
        status, profile = call("/registro", account)
        assert status == 201 and profile["rol"] == "Paciente", (status, profile)
        assert "contrasena" not in profile and "password" not in profile
        assert call("/registro", {**account, "correo": "PRUEBA@example.com"})[0] == 409
        race_account = {**account, "correo": "concurrente@example.com"}
        with ThreadPoolExecutor(2) as executor:
            results = list(executor.map(lambda _: call("/registro", race_account)[0], range(2)))
        assert sorted(results) == [201, 409], results
        assert call("/login", {"correo": account["correo"], "password": "incorrecta"})[0] == 401
        assert call("/login", {"correo": "ausente@example.com", "password": password})[0] == 401
        assert call("/login", {"correo": "demo@nura.com", "password": "demo123"})[0] == 401
        status, session = call("/login", {"correo": " PRUEBA@EXAMPLE.COM ", "password": password})
        assert status == 200, (status, session)
        token = session["access_token"]
        assert call("/perfil", token=token) == (200, profile)
        assert call("/perfil")[0] == 401
        assert call("/perfil", token="invalid")[0] == 401
        for signing_key, expiry in ((key, -1), (secrets.token_urlsafe(48), 3600)):
            invalid = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) + timedelta(seconds=expiry)}, signing_key, algorithm="HS256")
            assert call("/perfil", token=invalid)[0] == 401
        with connect() as conn:
            stored = conn.execute("SELECT contrasena, tipo FROM public.usuario WHERE correo=%s", (account["correo"],)).fetchone()
            assert stored[0] != password and stored[0].startswith("$argon2id$")
            assert PasswordHasher().verify(stored[0], password) and stored[1] == "Paciente"
        server.terminate(); server.wait(5)
        server = start()
        assert call("/perfil", token=token) == (200, profile)
        assert call("/login", {"correo": account["correo"], "password": password})[0] == 200
        with connect() as conn:
            for role in ("Nutrióloga", "Psicóloga"):
                conn.execute("UPDATE public.usuario SET tipo=%s WHERE correo=%s", (role, account["correo"]))
                conn.commit()
                assert call("/perfil", token=token)[1]["rol"] == role
            conn.execute("DELETE FROM public.usuario WHERE correo=%s", (account["correo"],))
        assert call("/perfil", token=token)[0] == 401
        server.terminate(); server.wait(5)
        server = start({"DB_PORT": "1"})
        assert call("/login", {"correo": "demo@nura.com", "password": "demo123"})[0] == 503
        print("OK: registro PostgreSQL, validaciones, duplicados concurrentes, Argon2, login, JWT, persistencia tras reinicio, roles y fallo de BD sin acceso demo")
    finally:
        if server is not None and server.poll() is None:
            server.terminate(); server.wait(5)

if __name__ == "__main__":
    run()
