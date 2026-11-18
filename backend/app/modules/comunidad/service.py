import copy
import hashlib
import hmac
import json
import logging
import os
import re
import time
from threading import Lock
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from fastapi import HTTPException

from . import storage
from .schemas import FacebookFeedPage, FacebookPost
from .security import check_rate, decode_cursor, encode_cursor

_cache = {}
_cache_lock = Lock()
_ERROR = "No se pudieron obtener las publicaciones de Facebook. Inténtalo más tarde."
_FIELDS = "id,message,created_time,permalink_url,full_picture"
logger = logging.getLogger(__name__)


def _remember(key, payload, failed=False):
    # Llamar bajo _cache_lock; también los errores consumen un espacio acotado.
    if key not in _cache and len(_cache) >= 128:
        del _cache[min(_cache, key=lambda item: _cache[item][0])]
    _cache[key] = (time.monotonic() + (5 if failed else 60), copy.deepcopy(payload), failed)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Nunca reenviar la credencial a otro destino.


def page_id():
    value = os.getenv("FACEBOOK_PAGE_ID", "").strip()
    if not re.fullmatch(r"[0-9]{1,64}", value):
        raise HTTPException(503, "Las publicaciones de Facebook no están configuradas.")
    return value


def _settings():
    page = page_id()
    token = os.getenv("FACEBOOK_PAGE_ACCESS_TOKEN", "").strip()
    secret = os.getenv("FACEBOOK_APP_SECRET", "").strip()
    if not token or len(token) > 16384 or any(ord(c) < 32 or ord(c) > 126 for c in token + secret):
        raise HTTPException(503, "Las publicaciones de Facebook no están configuradas.")
    return page, token, secret


def validate_post_id(value, page):
    if len(value) > 140 or not re.fullmatch(re.escape(page) + r"_[0-9]+", value):
        raise HTTPException(422, "La publicación no pertenece a la página configurada.")


def _graph(relative, params, config, deadline, missing_ok=False):
    page, token, secret = config
    # La huella invalida la caché al rotar token/secreto, sin guardarlos en la clave.
    fingerprint = hashlib.sha256((page + "|" + token + "|" + secret).encode()).hexdigest()
    key = (fingerprint, relative, tuple(sorted(params.items())))
    remaining = deadline - time.monotonic()
    if remaining <= 0 or not _cache_lock.acquire(timeout=max(0, remaining)):
        raise HTTPException(502, _ERROR)
    try:
        now = time.monotonic()
        for old in list(_cache):
            if _cache[old][0] <= now:
                del _cache[old]
        if key in _cache:
            _, payload, failed = _cache[key]
            if failed:
                raise HTTPException(502, _ERROR)
            return copy.deepcopy(payload)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise HTTPException(502, _ERROR)
        check_rate("facebook-provider", limit=60)
        query = dict(params)
        if secret:
            query["appsecret_proof"] = hmac.new(secret.encode(), token.encode(), hashlib.sha256).hexdigest()
        request = Request(f"https://graph.facebook.com/v26.0/{relative}?{urlencode(query)}",
                          headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
        try:
            with build_opener(NoRedirect()).open(request, timeout=min(5, remaining)) as response:
                raw = response.read(2_000_001)
            if len(raw) > 2_000_000 or time.monotonic() > deadline:
                raise ValueError()
            payload = json.loads(raw)
            if not isinstance(payload, dict) or "error" in payload:
                raise ValueError()
        except HTTPError as error:
            # Solo el error específico de un objeto inexistente se trata como eliminado.
            missing = error.code == 404
            try:
                meta = json.loads(error.read(65536)).get("error", {})
                missing = missing or (meta.get("code") == 100 and meta.get("error_subcode") == 33)
            except (ValueError, AttributeError, OSError):
                pass
            logger.warning("Facebook respondió HTTP %s; detalles privados omitidos", error.code)
            if missing_ok and missing:
                payload = None
            else:
                _remember(key, None, failed=True)
                raise HTTPException(502, _ERROR) from None
        except (URLError, OSError, ValueError, TypeError):
            _remember(key, None, failed=True)
            raise HTTPException(502, _ERROR) from None
        _remember(key, payload)
        return payload
    finally:
        _cache_lock.release()


def _post(payload, page, pinned=False):
    try:
        post = FacebookPost.model_validate(payload)
        validate_post_id(post.id, page)
        return post.model_copy(update={"pinned": pinned})
    except (ValueError, TypeError, HTTPException):
        raise HTTPException(502, _ERROR) from None


def _detail(post_id, config, deadline):
    validate_post_id(post_id, config[0])
    payload = _graph(post_id, {"fields": _FIELDS + ",from"}, config, deadline, missing_ok=True)
    if payload is None:
        return None
    if not isinstance(payload.get("from"), dict) or str(payload["from"].get("id")) != config[0] or payload.get("id") != post_id:
        raise HTTPException(502, _ERROR)
    return _post(payload, config[0], pinned=True)


def list_facebook_posts(cursor=None):
    config = _settings()
    page = config[0]
    pins = storage.list_pins(page)
    after = decode_cursor(cursor, page, pins) if cursor else None
    deadline = time.monotonic() + 12
    posts = []
    excluded = {pin["post_id"] for pin in pins}
    if not cursor:
        for pin in pins:
            post = _detail(pin["post_id"], config, deadline)
            if post is not None:
                posts.append(post)
    next_after = None
    seen_cursors = set()
    # Como máximo tres fijadas pueden ocupar sitios del feed; cuatro lotes bastan.
    for _ in range(4):
        params = {"fields": _FIELDS, "limit": 9 - len(posts)}
        if after:
            params["after"] = after
        payload = _graph(f"{page}/posts", params, config, deadline)
        data = payload.get("data")
        if not isinstance(data, list) or len(data) > params["limit"]:
            raise HTTPException(502, _ERROR)
        for raw in data:
            post = _post(raw, page)
            if post.id not in excluded:
                posts.append(post)
                excluded.add(post.id)
        paging = payload.get("paging") or {}
        cursors = paging.get("cursors") if isinstance(paging, dict) else None
        next_after = cursors.get("after") if isinstance(cursors, dict) and paging.get("next") else None
        if next_after is not None and (not isinstance(next_after, str) or not 1 <= len(next_after) <= 4096 or any(ord(c) < 32 for c in next_after)):
            raise HTTPException(502, _ERROR)
        if not data or next_after in seen_cursors or next_after == after:
            next_after = None
        if len(posts) == 9 or not next_after:
            break
        seen_cursors.add(next_after)
        after = next_after
    return FacebookFeedPage(posts=posts, next_cursor=encode_cursor(next_after, page, pins) if next_after else None)


def change_pin(post_id, actor_id, pinned, actor_role="Admin"):
    page = page_id()
    validate_post_id(post_id, page)
    if pinned:
        # Evitar la consulta a Meta en reintentos que ya están guardados.
        existing = storage.list_pins(page)
        if not any(pin["post_id"] == post_id for pin in existing):
            if len(existing) >= 3:
                raise HTTPException(409, "Ya hay tres publicaciones fijadas. Desfija una antes de añadir otra.")
            if _detail(post_id, _settings(), time.monotonic() + 12) is None:
                raise HTTPException(404, "Esta publicación ya no está disponible en Facebook.")
    return storage.set_pin(page, post_id, actor_id, pinned, actor_role)
