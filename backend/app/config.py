from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    database_url: str = "postgresql+psycopg://kaeribin:kaeribin@localhost:5432/kaeribin"
    # Secrets have no usable default: auth answers 503 until both are set (>= 32 chars each).
    auth_pepper: SecretStr = SecretStr("")
    auth_jwt_secret: SecretStr = SecretStr("")
    auth_token_ttl_minutes: int = 30
    auth_argon_time_cost: int = 3
    auth_argon_memory_cost: int = 65536  # KiB
    auth_argon_parallelism: int = 4
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: SecretStr = SecretStr("")
