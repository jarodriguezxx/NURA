from datetime import datetime
from urllib.parse import urlsplit

from pydantic import BaseModel, field_validator


class FacebookPost(BaseModel):
    id: str
    message: str | None = None
    created_time: datetime | None = None
    permalink_url: str | None = None
    full_picture: str | None = None

    @field_validator("permalink_url", "full_picture")
    @classmethod
    def safe_url(cls, value):
        if value is not None:
            url = urlsplit(value)
            if url.scheme != "https" or not url.hostname or url.username or url.password:
                raise ValueError("El enlace debe ser HTTPS y no incluir credenciales.")
        return value
