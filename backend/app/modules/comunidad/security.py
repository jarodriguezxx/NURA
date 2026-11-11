"""Límites locales y cursores de propósito separado de los JWT de sesión."""
import hashlib
import hmac
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from threading import Lock

import jwt
from fastapi import HTTPException

from ..autenticacion.service import SECRET_KEY

_KEY = hmac.new(SECRET_KEY.encode(), b"nura-facebook-pagination", hashlib.sha256).digest()
_buckets = {}
_lock = Lock()


def check_rate(identity, limit=30):
    key = hashlib.sha256(identity.encode()).hexdigest()
    now = time.monotonic()
    with _lock:
        for old in list(_buckets):
            if not _buckets[old] or _buckets[old][-1] <= now - 60:
                del _buckets[old]
        if key not in _buckets and len(_buckets) >= 2048:
            raise HTTPException(429, "Hay demasiadas solicitudes. Inténtalo en un minuto.", headers={"Retry-After": "60"})
        bucket = _buckets.setdefault(key, deque())
        while bucket and bucket[0] <= now - 60:
            bucket.popleft()
        if len(bucket) >= limit:
            raise HTTPException(429, "Hay demasiadas solicitudes. Inténtalo en un minuto.", headers={"Retry-After": "60"})
        bucket.append(now)


def revision(pins):
    return hashlib.sha256("|".join(f'{p["posicion"]}:{p["post_id"]}' for p in pins).encode()).hexdigest()


def encode_cursor(after, page_id, pins):
    return jwt.encode({"after": after, "page": page_id, "revision": revision(pins),
                       "aud": "facebook-feed", "iss": "nura",
                       "exp": datetime.now(timezone.utc) + timedelta(minutes=15)}, _KEY, algorithm="HS256")


def decode_cursor(value, page_id, pins):
    try:
        payload = jwt.decode(value, _KEY, algorithms=["HS256"], audience="facebook-feed", issuer="nura",
                             options={"require": ["exp", "after", "page", "revision"]})
        after = payload["after"]
        if payload["page"] != page_id or not isinstance(after, str) or not 1 <= len(after) <= 4096 or any(ord(c) < 32 for c in after):
            raise ValueError()
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise HTTPException(422, "La continuación no es válida o expiró. Actualiza las publicaciones.") from None
    if payload["revision"] != revision(pins):
        raise HTTPException(409, "Las publicaciones fijadas cambiaron. Actualiza las publicaciones.")
    return after
