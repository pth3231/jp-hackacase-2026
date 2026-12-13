from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    pdf_font_path: str = str(
        Path(__file__).resolve().parents[1] / "shipments/fonts/BIZUDGothic-Regular.ttf"
    )
    pdf_issuer: str = "Kaeribin"
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[3] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "kaeribin API"
    database_url: SecretStr = SecretStr("postgresql+psycopg://localhost:5432/logistics")

    # Auth. Secrets have no usable default: auth answers 503 until both are set (>= 32 chars each).
    auth_pepper: SecretStr = SecretStr("")
    auth_jwt_secret: SecretStr = SecretStr("")
    auth_token_ttl_minutes: int = 30
    qr_secret: SecretStr = SecretStr("")  # >= 32 chars; no QR codes and no scanning until set
    google_routes_api_key: SecretStr = SecretStr("")
    # LINE Messaging API push to one demo phone; nothing is sent unless both are set.
    line_channel_access_token: SecretStr = SecretStr("")
    line_demo_user_id: str = ""
    cors_origins: str = ""  # comma-separated browser origins allowed to call the API (dev only)
    auth_cookie_secure: bool = True  # set false only for plain-http local runs
    auth_argon_time_cost: int = 3
    auth_argon_memory_cost: int = 65536  # KiB
    auth_argon_parallelism: int = 4
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: SecretStr = SecretStr("")


settings = Settings()
