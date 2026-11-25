"""Prueba HTTP real sin dependencias de testing: python smoke_test.py."""
import json
import os
import socket
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import jwt

TEST_KEY = "solo-para-pruebas-no-usar-en-produccion"


def run():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--port", str(port)],
        cwd=Path(__file__).parent,
        env={**os.environ, "JWT_SECRET": TEST_KEY, "AUTH_MODE": "demo"},
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    def call(path, body=None, token=None, method=None, headers=None):
        request_headers = {"Content-Type": "application/json", **(headers or {})}
        if token:
            request_headers["Authorization"] = "Bearer " + token
        request = Request(
            f"http://127.0.0.1:{port}" + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers=request_headers, method=method,
        )
        try:
            response = urlopen(request, timeout=2)
        except HTTPError as error:
            response = error
        with response:
            raw = response.read()
            data = json.loads(raw) if "application/json" in response.headers.get("Content-Type", "") else raw.decode()
            return response.status, data, response.headers

    try:
        for _ in range(50):
            try:
                status, health, _ = call("/health")
                break
            except URLError:
                time.sleep(0.1)
        else:
            raise RuntimeError("FastAPI no arrancó")
        assert status == 200 and health["status"] == "ok"
        assert call("/login", {"correo": "demo@nura.com", "password": "incorrecta"})[0] == 401
        status, login, login_headers = call("/login", {"correo": "demo@nura.com", "password": "demo123"})
        assert status == 200 and login["token_type"] == "bearer" and login["expires_in"] == 300
        cookie = login_headers["Set-Cookie"].split(";", 1)[0]
        assert "HttpOnly" in login_headers["Set-Cookie"] and "SameSite=lax" in login_headers["Set-Cookie"]
        status, admin_login, _ = call("/admin/login", {"correo": "admin@nura.com", "password": "admin123"})
        assert status == 503, "El acceso de administrador exige activar PostgreSQL en el backend."
        status, profile, _ = call("/perfil", token=login["access_token"])
        assert status == 200 and profile == {
            "nombre": "Mariana López", "correo": "demo@nura.com", "rol": "Paciente",
        }
        status, restored, _ = call("/session/restore", method="POST", headers={
            "Cookie": cookie, "Origin": "http://localhost:5173",
        })
        assert status == 200 and restored["expires_in"] == 300
        assert call("/perfil", token=login["access_token"])[0] == 200
        status, _, _ = call("/logout", method="POST", headers={"Cookie": cookie})
        assert status == 200 and call("/perfil", token=restored["access_token"])[0] == 401
        assert call("/perfil")[0] == 401
        assert call("/perfil", token="invalido")[0] == 401
        for correo, nombre, rol in (
            ("nutriologa@nura.com", "Andrea Ruiz", "Nutrióloga"),
            ("psicologa@nura.com", "Valeria Ortiz", "Psicóloga"),
        ):
            status, login, _ = call("/login", {"correo": correo, "password": "demo123"})
            assert status == 200 and login["token_type"] == "bearer" and login["expires_in"] == 300
            status, profile, _ = call("/perfil", token=login["access_token"])
            assert status == 200 and profile == {"nombre": nombre, "correo": correo, "rol": rol}
        expired = jwt.encode(
            {"sub": "demo@nura.com", "exp": datetime.now(timezone.utc) - timedelta(seconds=1)},
            TEST_KEY, algorithm="HS256",
        )
        assert call("/perfil", token=expired)[0] == 401
        forged = jwt.encode(
            {"sub": "demo@nura.com", "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
            "otra-clave-solo-para-pruebas-123456", algorithm="HS256",
        )
        assert call("/perfil", token=forged)[0] == 401
        status, _, headers = call("/login", method="OPTIONS", headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        })
        assert status == 200 and headers["Access-Control-Allow-Origin"] == "http://localhost:5173"
        # PUT is the preflighted method of the ficha reorder endpoint: without it the
        # browser blocks the request before it ever reaches the API.
        status, _, _ = call("/workshops/1/activities/order", method="OPTIONS", headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization, content-type",
        })
        assert status == 200, "El preflight CORS de PUT debe responder 200"
        assert "Access-Control-Allow-Origin" not in call(
            "/health", headers={"Origin": "https://example.com"},
        )[2]
        print("OK: login, cookie HttpOnly, restauración, revocación/logout, perfiles, JWT y CORS")
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == "__main__":
    run()
