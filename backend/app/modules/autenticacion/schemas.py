from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

class LoginRequest(BaseModel):
    correo: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=256)

class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: str = Field(min_length=2, max_length=100)
    correo: EmailStr = Field(max_length=100)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("nombre", "correo", mode="before")
    @classmethod
    def strip_fields(cls, value):
        return value.strip() if isinstance(value, str) else value

class GoogleLoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    credential: str = Field(min_length=1, max_length=16000)

class GoogleLinkRequest(GoogleLoginRequest):
    password: str = Field(min_length=1, max_length=256)

class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: str = Field(min_length=2, max_length=120)
    ocupacion: str | None = Field(default=None, max_length=80)
    descripcion: str | None = Field(default=None, max_length=500)
    pseudonimo: str | None = Field(default=None, max_length=32)
    usar_pseudonimo: bool | None = Field(default=None)
    metas: list[str] | None = Field(default=None, max_length=5)
    telefono: str | None = Field(default=None, max_length=20)

    @field_validator("nombre", "ocupacion", "descripcion", "pseudonimo", "telefono", mode="before")
    @classmethod
    def strip_fields(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("metas", mode="after")
    @classmethod
    def clean_metas(cls, value):
        if value is None:
            return None
        return [item.strip()[:120] for item in value if item.strip()]

class ProfilePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    contrasena_actual: str = Field(min_length=1, max_length=256)
    contrasena: str = Field(min_length=12, max_length=128)

class ProfileDeleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    contrasena: str | None = Field(default=None, min_length=1, max_length=256)
    credential: str | None = Field(default=None, min_length=1, max_length=16000)
