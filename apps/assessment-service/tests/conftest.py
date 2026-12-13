from collections.abc import Iterator
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.schemas import AssessmentRequest, JobStatus, StatusResponse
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
    # No .env file: tests must not depend on the developer's local settings.
    return Settings(_env_file=None, **values)  # type: ignore[arg-type]


@pytest.fixture
def settings() -> Settings:
    return make_settings()


class FakeQueue:
    """Records jobs instead of putting them on Arq."""

    def __init__(self) -> None:
        self.jobs: list[AssessmentRequest] = []
        self.statuses: dict[UUID, StatusResponse] = {}

    async def enqueue(self, request: AssessmentRequest) -> None:
        self.jobs.append(request)

    async def status(self, assessment_id: UUID) -> StatusResponse:
        return self.statuses.get(
            assessment_id, StatusResponse(assessment_id=assessment_id, status=JobStatus.NOT_FOUND)
        )


@pytest.fixture
def queue() -> FakeQueue:
    return FakeQueue()


@pytest.fixture
def client(settings: Settings, queue: FakeQueue) -> Iterator[TestClient]:
    async def ready() -> bool:
        return True

    app = create_app(settings, redis_check=ready, queue=queue)
    from app.settings import get_settings

    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as test_client:
        yield test_client
