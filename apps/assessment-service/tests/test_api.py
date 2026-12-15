from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.main import create_app
from tests.conftest import SERVICE_TOKEN, FakeQueue, make_settings


def test_health_is_public_and_minimal(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_ready_reports_ok(client: TestClient) -> None:
    response = client.get("/health/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "checks": {"redis": "ok"}}


def test_ready_returns_503_when_redis_is_down() -> None:
    async def down() -> bool:
        return False

    with TestClient(create_app(make_settings(), redis_check=down, queue=FakeQueue())) as client:
        response = client.get("/health/ready")
    assert response.status_code == 503
    assert response.json()["checks"]["redis"] == "error"


def test_v1_requires_token(client: TestClient) -> None:
    response = client.get("/v1/ping")
    assert response.status_code == 401


def test_v1_rejects_wrong_token(client: TestClient) -> None:
    response = client.get("/v1/ping", headers={"Authorization": "Bearer wrong-token"})
    assert response.status_code == 401
    assert "wrong-token" not in response.text


def test_v1_accepts_service_token(client: TestClient) -> None:
    response = client.get("/v1/ping", headers={"Authorization": f"Bearer {SERVICE_TOKEN}"})
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_docs_disabled_outside_local() -> None:
    async def ready() -> bool:
        return True

    settings = make_settings(
        app_env="staging",
        pagespeed_api_key=SecretStr("k" * 39),
        scanner_info_url="https://example.test/en/scanner",
    )
    app = create_app(settings, redis_check=ready, queue=FakeQueue())
    with TestClient(app) as client:
        assert client.get("/docs").status_code == 404
        assert client.get("/openapi.json").status_code == 404
