"""Limite opcional de archivos de la publicacion; conserva el valor local por defecto."""
import os


def upload_limit(default_mb):
    raw = os.getenv("NURA_UPLOAD_MAX_MB", "")
    maximum = int(raw) if raw else default_mb
    if maximum < 1:
        raise ValueError("NURA_UPLOAD_MAX_MB debe ser positivo.")
    return min(default_mb, maximum) * 1024 * 1024
