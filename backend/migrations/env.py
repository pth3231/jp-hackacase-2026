from logging.config import fileConfig

from alembic import context

from app import models  # Register model imports from app/models/__init__.py
from app.db.base import Base
from app.db.session import engine

if context.config.config_file_name:
    fileConfig(context.config.config_file_name)

target_metadata = Base.metadata


def migrate() -> None:
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    context.configure(url=engine.url, target_metadata=target_metadata, literal_binds=True)
    migrate()
else:
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        migrate()
