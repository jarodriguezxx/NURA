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
from dotenv import load_dotenv
from argon2 import PasswordHasher
from psycopg.rows import dict_row


def run():
    load_dotenv(Path(__file__).parent / ".env")
    assert os.environ.get("DB_NAME", "").startswith("nura_auth_test_"), "Use a separate temporary test database"
    key = secrets.token_urlsafe(48)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**os.environ, "AUTH_MODE": "postgres", "JWT_SECRET": key}
    server = None

    def call(path, body=None, token=None, extra_headers=None, with_headers=False):
        headers = {"Content-Type": "application/json", **(extra_headers or {})}
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(f"http://127.0.0.1:{port}" + path,
                      data=json.dumps(body).encode() if body is not None else None, headers=headers)
        try:
            response = urlopen(req, timeout=15)
        except HTTPError as error:
            response = error
        with response:
            result = (response.status, json.loads(response.read()))
            return (*result, response.headers) if with_headers else result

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
        status, session, login_headers = call(
            "/login", {"correo": " PRUEBA@EXAMPLE.COM ", "password": password}, with_headers=True,
        )
        assert status == 200, (status, session)
        token = session["access_token"]
        actual_profile = call("/perfil", token=token)
        assert actual_profile[0] == 200 and all(actual_profile[1].get(key) == value for key, value in profile.items()), actual_profile
        assert "HttpOnly" in login_headers["Set-Cookie"]
        assert call("/perfil")[0] == 401
        assert call("/perfil", token="invalid")[0] == 401
        for signing_key, expiry in ((key, -1), (secrets.token_urlsafe(48), 3600)):
            invalid = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) + timedelta(seconds=expiry)}, signing_key, algorithm="HS256")
            assert call("/perfil", token=invalid)[0] == 401
        _, lifecycle_session, lifecycle_headers = call(
            "/login", {"correo": account["correo"], "password": password}, with_headers=True,
        )
        cookie = lifecycle_headers["Set-Cookie"].split(";", 1)[0]
        status, restored = call(
            "/session/restore", body={}, extra_headers={"Cookie": cookie, "Origin": "http://localhost:5173"},
        )
        assert status == 200 and restored["expires_in"] == 300, (status, restored)
        assert call("/perfil", token=restored["access_token"])[0] == 200
        assert call("/logout", body={}, extra_headers={"Cookie": cookie}) == (200, {"cerrada": True})
        assert call("/perfil", token=restored["access_token"])[0] == 401
        assert call("/perfil", token=token)[0] == 200
        _, expired_session, expired_headers = call(
            "/login", {"correo": account["correo"], "password": password}, with_headers=True,
        )
        expired_cookie = expired_headers["Set-Cookie"].split(";", 1)[0]
        assert call(
            "/session/restore", body={},
            extra_headers={"Cookie": expired_cookie, "Origin": "https://unexpected.invalid"},
        )[0] == 403
        session_id = jwt.decode(expired_session["access_token"], options={"verify_signature": False})["sid"]
        with connect() as conn:
            conn.execute(
                "UPDATE public.auth_session SET last_activity_at=statement_timestamp()-interval '301 seconds' "
                "WHERE session_id=%s", (session_id,),
            )
        status, _ = call(
            "/session/restore", body={},
            extra_headers={"Cookie": expired_cookie, "Origin": "http://localhost:5173"},
        )
        assert status == 401
        assert call("/perfil", token=expired_session["access_token"])[0] == 401
        with connect() as conn:
            stored = conn.execute("SELECT contrasena, tipo FROM public.usuario WHERE correo=%s", (account["correo"],)).fetchone()
            assert stored[0] != password and stored[0].startswith("$argon2id$")
            assert PasswordHasher().verify(stored[0], password) and stored[1] == "Paciente"
        server.terminate(); server.wait(5)
        server = start()
        after_restart = call("/perfil", token=token)
        assert after_restart[0] == 200 and all(after_restart[1].get(key) == value for key, value in profile.items())
        status, renewed = call("/login", {"correo": account["correo"], "password": password})
        assert status == 200
        token = renewed["access_token"]
        with connect() as conn:
            for role in ("Nutrióloga", "Psicóloga"):
                conn.execute("UPDATE public.usuario SET tipo=%s WHERE correo=%s", (role, account["correo"]))
                conn.commit()
                # A professional needs an active specialist row; this synthetic user has none.
                assert call("/perfil", token=token)[0] == 403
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
