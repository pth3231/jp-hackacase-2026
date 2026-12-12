from collections.abc import Iterator

import pytest
from testcontainers.core.container import DockerContainer
from testcontainers.core.waiting_utils import wait_for_logs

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
