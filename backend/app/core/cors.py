from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


def add_cors(app: FastAPI, origins: str) -> None:
    """Allow the listed origins (comma-separated) to call the API from a browser. Empty: none.

    Needed only when a web app runs on another origin (e.g. the Expo web preview in dev); the
    Vite apps use a same-origin proxy instead. Bearer tokens only: no cookies cross origins.
    """
    allowed = [o.strip() for o in origins.split(",") if o.strip()]
    if allowed:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=allowed,
            allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "If-Price-Yen"],
        )
