import json
import os
import re
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import HTTPException

from .schemas import FacebookPost


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # No reenviar la credencial de la página a otro destino.
        return None


def list_facebook_posts():
    page_id = os.getenv("FACEBOOK_PAGE_ID", "").strip()
    token = os.getenv("FACEBOOK_PAGE_ACCESS_TOKEN", "").strip()
    if not re.fullmatch(r"[0-9]+", page_id) or not token or "\n" in token or "\r" in token:
        raise HTTPException(503, "Las publicaciones de Facebook no están configuradas.")

    query = urlencode({
        "fields": "id,message,created_time,permalink_url,full_picture",
        "limit": 10,
    })
    request = Request(
        f"https://graph.facebook.com/v26.0/{page_id}/posts?{query}",
        headers={"Authorization": "Bearer " + token, "Accept": "application/json"},
    )
    try:
        with build_opener(NoRedirect()).open(request, timeout=10) as response:
            # Evitar respuestas ilimitadas; el feed solo necesita diez publicaciones.
            raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("Respuesta demasiado grande")
        payload = json.loads(raw)
        if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
            raise ValueError("Respuesta inesperada")
        # Solo se devuelven los campos del contrato, nunca paging ni tokens de Meta.
        return [FacebookPost.model_validate(post) for post in payload["data"][:10]]
    except (URLError, OSError, ValueError, TypeError):
        # No exponer respuestas, URLs o excepciones del proveedor con datos privados.
        raise HTTPException(502, "No se pudieron obtener las publicaciones de Facebook. Inténtalo más tarde.") from None
