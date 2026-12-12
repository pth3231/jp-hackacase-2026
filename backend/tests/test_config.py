import pytest

from app.core.config import Settings


@pytest.fixture(autouse=True)
def clear_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(Settings.model_config, "env_file", None)
    for key in ("APP_NAME", "DATABASE_URL", "app_name", "database_url"):
        monkeypatch.delenv(key, raising=False)


def test_defaults() -> None:
    settings = Settings()
    assert settings.app_name == "kaeribin API"
    assert (
        settings.database_url.get_secret_value() == "postgresql+psycopg://localhost:5432/logistics"
    )


def test_environment_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    url = "sqlite:///:memory:"
    monkeypatch.setenv("APP_NAME", "Test API")
    monkeypatch.setenv("DATABASE_URL", url)
    settings = Settings()
    assert settings.app_name == "Test API"
    assert settings.database_url.get_secret_value() == url


def test_credentials_are_masked(monkeypatch: pytest.MonkeyPatch) -> None:
    url = "postgresql+psycopg://dummy_user:dummy_password@localhost/test"
    monkeypatch.setenv("DATABASE_URL", url)
    settings = Settings()
    assert settings.database_url.get_secret_value() == url
    for output in (repr(settings), str(settings), settings.model_dump_json()):
        assert "dummy_user" not in output
        assert "dummy_password" not in output
