from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    phone_backend_url: str = "http://localhost:8000"
    phone_desk_email: str = ""
    phone_desk_password: SecretStr = SecretStr("")
    phone_agent_port: int = 8200
