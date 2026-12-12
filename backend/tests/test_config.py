import pytest

from app.core.config import Settings


@pytest.fixture(autouse=True)
def clear_settings(monkeypatch):
    for key in ("APP_NAME", "DATABASE_URL", "app_name", "database_url"):
        monkeypatch.delenv(key, raising=False)


def test_defaults():
    settings = Settings(_env_file=None)
    assert settings.app_name == "Logistics Booking API"
    assert settings.database_url.get_secret_value() == "postgresql+psycopg://localhost:5432/logistics"


def test_environment_overrides(monkeypatch):
    url = "sqlite:///:memory:"
    monkeypatch.setenv("APP_NAME", "Test API")
    monkeypatch.setenv("DATABASE_URL", url)
    settings = Settings(_env_file=None)
    assert settings.app_name == "Test API"
    assert settings.database_url.get_secret_value() == url


def test_credentials_are_masked(monkeypatch):
    url = "postgresql+psycopg://dummy_user:dummy_password@localhost/test"
    monkeypatch.setenv("DATABASE_URL", url)
    settings = Settings(_env_file=None)
    assert settings.database_url.get_secret_value() == url
    for output in (repr(settings), str(settings), settings.model_dump_json()):
        assert "dummy_user" not in output
        assert "dummy_password" not in output
