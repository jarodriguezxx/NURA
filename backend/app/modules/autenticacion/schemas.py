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
