"""Servidor SOLO para regresión: Meta simulado, auth y fijadas en PostgreSQL real.

No usar como entrypoint del producto. Rechaza bases que no sean temporales.
"""
import os

if not os.getenv("DB_NAME", "").startswith("nura_auth_test_") or os.getenv("AUTH_MODE") != "postgres":
    raise SystemExit("Usar exclusivamente AUTH_MODE=postgres y DB_NAME=nura_auth_test_*.")

# Impedir que la configuración privada local active llamadas a Meta.
os.environ["FACEBOOK_PAGE_ID"] = "123456"
os.environ["FACEBOOK_PAGE_ACCESS_TOKEN"] = "token-sintetico-solo-pruebas"
os.environ["FACEBOOK_APP_SECRET"] = ""

from app.main import app
from app.modules.comunidad import service


def fake_graph(relative, params, config, deadline, missing_ok=False):
    def post(number):
        return {"id": f"123456_{number}", "message": f"Publicación de prueba {number}",
                "created_time": "2026-11-11T12:00:00Z", "from": {"id": "123456"},
                "permalink_url": f"https://www.facebook.com/123456/posts/{number}"}
    if "/" not in relative:
        return post(int(relative.split("_")[1]))
    offset = int(params.get("after", "0"))
    end = min(18, offset + params["limit"])
    return {"data": [post(i) for i in range(offset + 1, end + 1)],
            "paging": {"next": "not-forwarded" if end < 18 else None, "cursors": {"after": str(end)}}}


if __name__ == "__main__":
    import uvicorn
    service._graph = fake_graph
    uvicorn.run(app, host="127.0.0.1", port=int(os.environ["NURA_TEST_PORT"]), log_level="warning")
