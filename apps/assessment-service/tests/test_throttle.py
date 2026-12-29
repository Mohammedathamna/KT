"""At most two requests per second to one website, across all assessments (SECURITY.md 3.4)."""

import asyncio
import itertools
import os
import time
from collections.abc import AsyncIterator, Callable
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from redis.asyncio import Redis

from app.collectors import links
from app.security.safe_http import FetchFailed, SafeHttpClient
from app.security.throttle import HostBusy, HostThrottle, SharedHostThrottle, Throttle


class OneRedis:
    """Runs the reservation script in Python: one state, however many throttles use it."""

    def __init__(self) -> None:
        self.next: dict[str, float] = {}

    async def eval(self, script: str, numkeys: int, key: str, interval: int, max_wait: int) -> int:
        now = time.monotonic() * 1000
        start = max(now, self.next.get(key, 0))
        if start - now > max_wait:
            return -1
        self.next[key] = start + interval
        return int(start - now)


class BrokenRedis:
    def __init__(self, *, hang: bool = False) -> None:
        self.hang = hang

    async def eval(self, *args: Any) -> int:
        if self.hang:
            await asyncio.sleep(60)
        raise ConnectionError("redis is down")


@pytest.fixture(params=["stand-in", "redis"])
async def redis(request: pytest.FixtureRequest) -> AsyncIterator[Any]:
    """The script itself needs a real Redis: set TEST_REDIS_URL (CI does)."""
    if request.param == "stand-in":
        yield OneRedis()
        return
    url = os.environ.get("TEST_REDIS_URL")
    if not url:
        pytest.skip("TEST_REDIS_URL is not set")
    real = Redis.from_url(url)
    yield real
    await real.aclose()


def client(throttle: Throttle, sent: list[tuple[str, float]], delay: float = 0) -> SafeHttpClient:
    async def resolve(host: str, port: int) -> list[str]:
        return ["93.184.215.14"]

    async def handler(request: httpx2.Request) -> httpx2.Response:
        sent.append((request.headers["host"], time.monotonic()))
        await asyncio.sleep(delay)
        return httpx2.Response(200, headers={"content-type": "text/html"}, text="ok")

    return SafeHttpClient(resolver=resolve, transport=httpx2.MockTransport(handler), throttle=throttle)


def gaps(sent: list[tuple[str, float]], host: str) -> list[float]:
    times = sorted(at for name, at in sent if name == host)
    return [later - earlier for earlier, later in itertools.pairwise(times)]


async def test_concurrent_assessments_and_paths_share_one_limit(redis: Any) -> None:
    host, other = f"{uuid4().hex}.example.com", f"{uuid4().hex}.example.com"
    sent: list[tuple[str, float]] = []

    async def assessment(number: int) -> None:
        # Its own client and throttle object, as in two worker processes.
        async with client(SharedHostThrottle(redis, per_second=10), sent) as http:
            await asyncio.gather(*(http.get(f"https://{host}/{number}/{path}") for path in range(2)))

    started = time.monotonic()
    async with client(SharedHostThrottle(redis, per_second=10), sent) as http:
        await asyncio.gather(*(assessment(n) for n in range(4)), http.get(f"https://{other}/"))

    assert len(gaps(sent, host)) == 7
    assert time.monotonic() - started >= 0.68  # 8 requests, 0.1 s apart
    assert min(gaps(sent, host)) >= 0.04  # spaced out (timers are not exact), never a burst
    assert next(at for name, at in sent if name == other) - started < 0.4  # another host does not wait


async def test_waiting_is_bounded_and_a_refusal_takes_no_slot(redis: Any) -> None:
    host = f"{uuid4().hex}.example.com"
    throttle = SharedHostThrottle(redis, per_second=10, max_wait=0.25)
    results = await asyncio.gather(*(throttle.wait(host) for _ in range(20)), return_exceptions=True)
    refused = [item for item in results if isinstance(item, HostBusy)]
    assert 16 <= len(refused) <= 18
    await asyncio.sleep(0.35)
    await throttle.wait(host)  # free again: the refused requests reserved nothing


@pytest.mark.parametrize("hang", [False, True])
async def test_without_redis_the_process_still_keeps_the_limit(hang: bool) -> None:
    throttle = SharedHostThrottle(BrokenRedis(hang=hang), per_second=10, redis_timeout=0.05)
    sent: list[tuple[str, float]] = []

    async def assessment() -> None:
        async with client(throttle, sent) as http:
            await http.get("https://example.com/")

    started = time.monotonic()
    await asyncio.gather(*(assessment() for _ in range(5)))
    assert time.monotonic() - started >= 0.38


async def test_the_local_limit_forgets_old_hosts() -> None:
    throttle = HostThrottle(per_second=100_000)
    for number in range(1500):
        await throttle.wait(f"{number}.example.com")
    assert len(throttle._next) <= 1001


class Slow:
    def __init__(self, seconds: float, *, busy_after: int = 10**6) -> None:
        self.seconds, self.left = seconds, busy_after

    async def wait(self, host: str) -> None:
        self.left -= 1
        if self.left < 0:
            raise HostBusy(host)
        await asyncio.sleep(self.seconds)


async def test_waiting_for_a_turn_does_not_count_as_a_slow_website() -> None:
    async with client(Slow(0.3), []) as http:
        assert (await http.get("https://example.com/", timeout_seconds=0.15)).status == 200
    # The website itself still has its time limit after the wait.
    async with client(Slow(0.1), [], delay=1) as http:
        with pytest.raises(FetchFailed) as caught:
            await http.get("https://example.com/", timeout_seconds=0.15)
    assert caught.value.code == "TIMEOUT"


async def test_links_without_a_turn_are_not_reported_as_broken() -> None:
    urls = [f"https://example.com/{number}" for number in range(5)]
    async with client(Slow(0, busy_after=3), []) as http:
        result = await links.collect(http, urls)
    assert (len(result.checked), result.skipped, result.broken) == (3, 2, [])
    assert links.findings(result) == []


async def test_the_worker_gives_every_assessment_the_same_throttle(monkeypatch: pytest.MonkeyPatch) -> None:
    for name, value in {
        "REDIS_URL": "redis://localhost:6379/0",
        "SERVICE_TOKEN": "x" * 40,
        "CALLBACK_SECRET": "y" * 40,
        "WEB_APP_INTERNAL_URL": "http://localhost:3000",
        "S3_ENDPOINT": "",
        "SENTRY_DSN": "",
    }.items():
        monkeypatch.setenv(name, value)
    from app import worker

    ctx: dict[str, Any] = {"redis": OneRedis()}
    await worker.startup(ctx)
    factory: Callable[[], SafeHttpClient] = ctx["deps"].client_factory
    first, second = factory(), factory()
    assert first is not second
    assert first._throttle is second._throttle
    assert isinstance(first._throttle, SharedHostThrottle)
