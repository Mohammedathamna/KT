"""Signed result delivery (ARCHITECTURE.md 5.5)."""

import hashlib
import hmac
import json
from datetime import UTC, datetime
from uuid import uuid4

import httpx2

from app.api.schemas import AssessmentResult, JobStatus, Limitations
from app.delivery.callback import deliver, sign
from tests.conftest import make_settings

SECRET = "c" * 40


def result() -> AssessmentResult:
    return AssessmentResult(
        assessment_id=uuid4(),
        attempt=1,
        status=JobStatus.SCORED,
        input_url="https://example.com",
        engine_version="0.1.0",
        scoring_version="2026.1",
        measured_at=datetime(2026, 12, 13, tzinfo=UTC),
        limitations=Limitations(checked=["html"]),
    )


async def no_sleep(seconds: float) -> None:
    return None


async def test_signs_the_timestamp_and_the_exact_body() -> None:
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(204)

    item = result()
    assert await deliver(item, make_settings(), transport=httpx2.MockTransport(handler), sleep=no_sleep)
    request = seen[0]
    assert str(request.url) == f"http://localhost:3000/api/internal/assessments/{item.assessment_id}/result"
    timestamp = request.headers["x-kt-timestamp"]
    expected = hmac.new(
        SECRET.encode(), f"{timestamp}.".encode() + request.content, hashlib.sha256
    ).hexdigest()
    assert request.headers["x-kt-signature"] == f"v1={expected}"
    assert json.loads(request.content)["attempt"] == 1


async def test_retries_with_a_new_attempt_number() -> None:
    attempts: list[int] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        attempts.append(json.loads(request.content)["attempt"])
        return httpx2.Response(503 if len(attempts) < 3 else 200)

    assert await deliver(result(), make_settings(), transport=httpx2.MockTransport(handler), sleep=no_sleep)
    assert attempts == [1, 2, 3]


async def test_stops_when_the_web_app_refuses_the_result() -> None:
    calls: list[int] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls.append(1)
        return httpx2.Response(401)

    assert not await deliver(
        result(), make_settings(), transport=httpx2.MockTransport(handler), sleep=no_sleep
    )
    assert calls == [1]


async def test_gives_up_after_the_last_retry() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("down")

    assert not await deliver(
        result(), make_settings(), transport=httpx2.MockTransport(handler), sleep=no_sleep
    )


def test_signature_format() -> None:
    assert sign("s", 1, b"{}") == "v1=" + hmac.new(b"s", b"1.{}", hashlib.sha256).hexdigest()
