from logging.config import fileConfig

from alembic import context
from sqlalchemy import Connection, create_engine, pool

from app import models as models
from app.db.base import Base

config = context.config
if config.config_file_name and config.file_config.has_section("loggers"):
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata
override = config.get_main_option("sqlalchemy.url")


def migrate() -> None:
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    from app.core.config import settings

    context.configure(
        url=override or settings.database_url.get_secret_value(),
        target_metadata=target_metadata,
        literal_binds=True,
    )
    migrate()
elif "connection" in config.attributes:
    # The caller controls the connection lifetime and any outer transaction.
    supplied = config.attributes["connection"]
    if not isinstance(supplied, Connection):
        raise TypeError("Expected a SQLAlchemy migration connection")
    context.configure(connection=supplied, target_metadata=target_metadata)
    migrate()
else:
    # A disposable test target must take precedence over application settings.
    if override is not None:
        engine = create_engine(override, poolclass=pool.NullPool)
    else:
        from app.db.session import engine

    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        migrate()
