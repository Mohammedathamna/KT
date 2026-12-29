"""DNS without an answer is not a website that does not exist (SECURITY.md section 3.2)."""

import asyncio
import socket
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.collectors import links
from app.pipeline.run import run_assessment
from app.security import safe_http
from app.security.safe_http import FetchFailed, SafeHttpClient, system_resolver
from app.security.throttle import HostThrottle
from tests.conftest import SERVICE_TOKEN
from tests.test_pipeline import deps, request

ANSWER = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.215.14", 443))]
TEMPORARY = socket.gaierror(socket.EAI_AGAIN, "try again")
MISSING = socket.gaierror(socket.EAI_NONAME, "no such name")


class Dns:
    """Replaces the system's DNS: gives the planned answers in order, the last one forever."""

    def __init__(self, *answers: Any) -> None:
        self.answers = list(answers)
        self.calls = 0

    async def __call__(self, *args: object, **kwargs: object) -> Any:
        answer = self.answers[min(self.calls, len(self.answers) - 1)]
        self.calls += 1
        if answer == "hang":
            await asyncio.sleep(60)
        if isinstance(answer, Exception):
            raise answer
        return answer


def use(monkeypatch: pytest.MonkeyPatch, *answers: Any) -> Dns:
    dns = Dns(*answers)

    async def getaddrinfo(self: object, *args: object, **kwargs: object) -> Any:
        return await dns(*args, **kwargs)

    monkeypatch.setattr(asyncio.BaseEventLoop, "getaddrinfo", getaddrinfo)
    monkeypatch.setattr(safe_http, "DNS_RETRY_SECONDS", 0)
    return dns


async def test_a_temporary_failure_is_tried_again(monkeypatch: pytest.MonkeyPatch) -> None:
    dns = use(monkeypatch, TEMPORARY, ANSWER)
    assert await system_resolver("example.com", 443) == ["93.184.215.14"]
    assert dns.calls == 2


async def test_a_name_that_does_not_exist_is_not_tried_again(monkeypatch: pytest.MonkeyPatch) -> None:
    dns = use(monkeypatch, MISSING)
    assert await system_resolver("example.com", 443) == []
    assert dns.calls == 1


@pytest.mark.parametrize("answer", [TEMPORARY, "hang"])
async def test_dns_without_an_answer_has_its_own_error(monkeypatch: pytest.MonkeyPatch, answer: Any) -> None:
    use(monkeypatch, answer)
    monkeypatch.setattr(safe_http, "DNS_TOTAL_SECONDS", 0.2)
    with pytest.raises(FetchFailed) as caught:
        await system_resolver("example.com", 443)
    assert caught.value.code == "DNS_UNAVAILABLE"


@pytest.mark.parametrize(
    ("answer", "status", "code"),
    [(TEMPORARY, 503, None), (MISSING, 200, "DNS_NO_ADDRESS")],
)
def test_url_check_tells_the_two_apart(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, answer: Exception, status: int, code: str | None
) -> None:
    use(monkeypatch, answer)
    response = client.post(
        "/v1/url-check",
        json={"url": "https://example.com"},
        headers={"Authorization": f"Bearer {SERVICE_TOKEN}"},
    )
    assert response.status_code == status
    assert response.json().get("code") == code


def no_dns_client() -> SafeHttpClient:
    async def resolve(host: str, port: int) -> list[str]:
        raise FetchFailed("DNS_UNAVAILABLE")

    def handler(request: httpx2.Request) -> httpx2.Response:
        raise AssertionError("no request may be sent without a checked address")

    return SafeHttpClient(
        resolver=resolve, transport=httpx2.MockTransport(handler), throttle=HostThrottle(per_second=1000)
    )


async def test_an_assessment_does_not_call_the_website_missing() -> None:
    dependencies = deps(None)
    dependencies.client_factory = no_dns_client
    result = await run_assessment(request(), dependencies)
    assert (result.status, result.failure_code) == ("FAILED", "UNREACHABLE")


async def test_links_are_not_reported_as_broken() -> None:
    async with no_dns_client() as http:
        result = await links.collect(http, ["https://example.com/a", "https://example.com/b"])
    assert (result.checked, result.skipped, result.broken) == ([], 2, [])
