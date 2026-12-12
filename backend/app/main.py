from collections.abc import Callable
from datetime import datetime

from fastapi import FastAPI
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.admin.router import router as admin_router
from app.auth import service
from app.auth.router import router as auth_router
from app.config import Settings


def create_app(
    settings: Settings | None = None, clock: Callable[[], datetime] | None = None
) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(title="kaeribin API")
    engine = create_async_engine(settings.database_url)  # connects lazily
    app.state.sessions = async_sessionmaker(engine, expire_on_commit=False)
    try:
        app.state.ctx = service.context_for(settings, *([clock] if clock else []))
    except ValueError:
        app.state.ctx = None  # secrets missing/short: auth routes answer 503, /health still works

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(auth_router)
    app.include_router(admin_router)
    return app


app = create_app()
