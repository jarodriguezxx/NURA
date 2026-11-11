from datetime import datetime
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator


class FacebookPost(BaseModel):
    id: str = Field(pattern=r"^[0-9]+_[0-9]+$", max_length=140)
    message: str | None = Field(default=None, max_length=30000)
    created_time: datetime | None = None
    permalink_url: str | None = None
    full_picture: str | None = None
    pinned: bool = False

    @field_validator("permalink_url", "full_picture")
    @classmethod
    def safe_url(cls, value, info):
        if value is not None:
            url = urlsplit(value)
            host = (url.hostname or "").lower()
            allowed = ("facebook.com",) if info.field_name == "permalink_url" else ("fbcdn.net", "facebook.com", "fbsbx.com")
            if (url.scheme != "https" or not host or url.username or url.password
                    or url.port not in (None, 443) or len(value) > 8192
                    or any(ord(char) < 32 for char in value)
                    or not any(host == domain or host.endswith("." + domain) for domain in allowed)):
                raise ValueError("El enlace debe ser HTTPS y no incluir credenciales.")
        return value


class FacebookFeedPage(BaseModel):
    posts: list[FacebookPost]
    next_cursor: str | None = None


class FacebookPin(BaseModel):
    post_id: str
    posicion: int
