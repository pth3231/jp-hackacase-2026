from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import Connection, create_engine
from testcontainers.community.postgres import PostgresContainer
from testcontainers.core.container import DockerContainer
from testcontainers.core.waiting_utils import wait_for_logs

from app.db import session

S3MOCK_IMAGE = "adobe/s3mock:latest"  # MinIO community images are no longer published


@pytest.fixture(scope="session")
def s3_emulator() -> Iterator[dict[str, str]]:
    with DockerContainer(S3MOCK_IMAGE).with_exposed_ports(9090) as c:
        wait_for_logs(c, "Started S3MockApplication")
        yield {
            "endpoint": f"http://{c.get_container_host_ip()}:{c.get_exposed_port(9090)}",
            "access_key": "test",
            "secret_key": "test",  # noqa: S105
        }


@pytest.fixture(scope="module")
def migration_target() -> Iterator[tuple[Config, Connection]]:
    """Keep every migration on a disposable connection, even in failure paths."""

    def reject_application_connection() -> None:
        pytest.fail("Migration tests must only use disposable PostgreSQL")

    with pytest.MonkeyPatch.context() as guard:
        guard.setattr(session.engine, "connect", reject_application_connection)
        with PostgresContainer("postgres:16-alpine", driver="psycopg") as pg:
            url = pg.get_connection_url()
            cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
            cfg.set_main_option("sqlalchemy.url", url)
            engine = create_engine(url)
            try:
                with engine.connect() as connection:
                    cfg.attributes["connection"] = connection
                    yield cfg, connection
            finally:
                engine.dispose()
