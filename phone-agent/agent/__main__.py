import httpx
import uvicorn

from agent.backend import Backend
from agent.config import Settings
from agent.main import create_app


def main() -> None:
    s = Settings()
    password = s.phone_desk_password.get_secret_value()
    if not s.phone_desk_email or not password:
        raise SystemExit("Set PHONE_DESK_EMAIL and PHONE_DESK_PASSWORD (see .env.example)")
    client = httpx.Client(base_url=s.phone_backend_url, timeout=10)
    # Local only: whoever reaches this page books on the phone desk's account.
    uvicorn.run(
        create_app(Backend(client, s.phone_desk_email, password)),
        host="127.0.0.1",
        port=s.phone_agent_port,
        access_log=False,
    )


if __name__ == "__main__":
    main()
