"""Create the first super_admin from BOOTSTRAP_ADMIN_* env vars (no-op if one exists).

Usage: cd backend && uv run python -m scripts.bootstrap_admin
"""

import asyncio

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.auth import service
from app.config import Settings


async def main() -> None:
    settings = Settings()
    email = settings.bootstrap_admin_email
    password = settings.bootstrap_admin_password.get_secret_value()
    if not email or not password:
        raise SystemExit("Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD")
    engine = create_async_engine(settings.database_url)
    async with async_sessionmaker(engine)() as session:
        created = await service.ensure_super_admin(
            session, service.context_for(settings), email, password
        )
        await session.commit()
    await engine.dispose()
    print("super_admin created" if created else "a super_admin already exists; nothing to do")


if __name__ == "__main__":
    asyncio.run(main())
