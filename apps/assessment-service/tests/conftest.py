from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.main import create_app
from app.settings import Settings

SERVICE_TOKEN = "t" * 40


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "app_env": "local",
        "redis_url": "redis://localhost:6379/1",
        "service_token": SecretStr(SERVICE_TOKEN),
        "callback_secret": SecretStr("c" * 40),
        "web_app_internal_url": "http://localhost:3000",
    }
    values.update(overrides)
    return Settings.model_validate(values)


@pytest.fixture
def settings() -> Settings:
    return make_settings()


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    async def ready() -> bool:
        return True

    app = create_app(settings, redis_check=ready)
    from app.settings import get_settings

    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as test_client:
        yield test_client
