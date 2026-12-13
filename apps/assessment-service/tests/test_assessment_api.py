"""The assessment endpoints of the internal API (ARCHITECTURE.md 5.2)."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.schemas import JobStatus, StatusResponse
from tests.conftest import SERVICE_TOKEN, FakeQueue

AUTH = {"Authorization": f"Bearer {SERVICE_TOKEN}"}


def test_accepts_a_job(client: TestClient, queue: FakeQueue) -> None:
    assessment_id = uuid4()
    response = client.post(
        "/v1/assessments",
        json={"assessment_id": str(assessment_id), "url": "https://example.com", "locale": "ar"},
        headers=AUTH,
    )
    assert response.status_code == 202
    assert response.json() == {"assessment_id": str(assessment_id), "status": "QUEUED"}
    job = queue.jobs[0]
    assert job.assessment_id == assessment_id
    assert job.use.value == "public"
    assert job.checks == ["pagespeed", "html", "links", "technology", "security_headers"]


@pytest.mark.parametrize(
    "body",
    [
        {"url": "https://example.com", "locale": "ar"},
        {"assessment_id": "not-a-uuid", "url": "https://example.com", "locale": "ar"},
        {
            "assessment_id": "7f3c9a2e-0000-7000-8000-000000000000",
            "url": "https://example.com",
            "locale": "fr",
        },
        {"assessment_id": "7f3c9a2e-0000-7000-8000-000000000000", "url": "", "locale": "en"},
        {
            "assessment_id": "7f3c9a2e-0000-7000-8000-000000000000",
            "url": "https://example.com",
            "locale": "en",
            "extra": True,
        },
    ],
)
def test_rejects_invalid_jobs(client: TestClient, queue: FakeQueue, body: dict[str, object]) -> None:
    assert client.post("/v1/assessments", json=body, headers=AUTH).status_code == 422
    assert queue.jobs == []


def test_assessment_routes_require_the_token(client: TestClient) -> None:
    assert client.post("/v1/assessments", json={}).status_code == 401
    assert client.get(f"/v1/assessments/{uuid4()}").status_code == 401
    assert client.post("/v1/url-check", json={"url": "https://example.com"}).status_code == 401


def test_status_of_an_unknown_job(client: TestClient) -> None:
    assessment_id = uuid4()
    response = client.get(f"/v1/assessments/{assessment_id}", headers=AUTH)
    assert response.json() == {"assessment_id": str(assessment_id), "status": "NOT_FOUND", "result": None}


def test_status_of_a_running_job(client: TestClient, queue: FakeQueue) -> None:
    assessment_id = uuid4()
    queue.statuses[assessment_id] = StatusResponse(assessment_id=assessment_id, status=JobStatus.RUNNING)
    assert client.get(f"/v1/assessments/{assessment_id}", headers=AUTH).json()["status"] == "RUNNING"


@pytest.mark.parametrize(
    ("url", "code"),
    [
        ("http://127.0.0.1/", "URL_IP_LITERAL"),
        ("localhost", "URL_HOST_BLOCKED"),
        ("ftp://example.com", "URL_SCHEME"),
    ],
)
def test_url_check_refuses_without_resolving(client: TestClient, url: str, code: str) -> None:
    response = client.post("/v1/url-check", json={"url": url}, headers=AUTH)
    assert response.json() == {"ok": False, "normalized_url": None, "code": code}
