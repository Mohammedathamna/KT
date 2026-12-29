"""Politeness limit towards scanned websites: at most 2 requests per second to one host.

SECURITY.md 3.4 promises this for the scanner as a whole, so the counter is in the assessment
service's Redis and shared by every assessment and worker (decision 0018). Each request reserves
the next free slot of its host and waits for it. A request that would wait longer than
`max_wait` is refused without taking a slot, so no queue can grow without end.
"""

import asyncio
import time
from typing import Any, Protocol

import structlog

log = structlog.get_logger()

REQUESTS_PER_SECOND = 2.0
MAX_WAIT_SECONDS = 30.0
REDIS_TIMEOUT_SECONDS = 2.0
_PRUNE_ABOVE = 1000

# Uses the Redis clock, so workers with different clocks still agree. Returns the wait in
# milliseconds, or -1 when it would be too long.
_RESERVE = """
local time = redis.call("TIME")
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local start = math.max(now, tonumber(redis.call("GET", KEYS[1]) or "0"))
if start - now > tonumber(ARGV[2]) then return -1 end
local next_free = start + tonumber(ARGV[1])
local keep_ms = next_free - now + 1000
redis.call("SET", KEYS[1], string.format("%.0f", next_free), "PX", string.format("%.0f", keep_ms))
return start - now
"""


class HostBusy(Exception):  # noqa: N818  # reads as a state: "host busy"
    """Too many requests to this host are already waiting."""


class Throttle(Protocol):
    async def wait(self, host: str) -> None:
        """Returns when a request to `host` may be sent. Raises `HostBusy`."""


class HostThrottle:
    """The limit inside one process: for tests, and while Redis is unavailable."""

    def __init__(
        self, per_second: float = REQUESTS_PER_SECOND, *, max_wait: float = MAX_WAIT_SECONDS
    ) -> None:
        self._interval = 1.0 / per_second
        self._max_wait = max_wait
        self._next: dict[str, float] = {}

    async def wait(self, host: str) -> None:
        # No await between reading and writing the slot, so tasks cannot take the same one.
        now = time.monotonic()
        if len(self._next) > _PRUNE_ABOVE:
            self._next = {name: free for name, free in self._next.items() if free > now}
        start = max(now, self._next.get(host, now))
        if start - now > self._max_wait:
            raise HostBusy(host)
        self._next[host] = start + self._interval
        if start > now:
            await asyncio.sleep(start - now)


class SharedHostThrottle:
    """The limit shared through Redis. Create one per process and give it to every client."""

    def __init__(
        self,
        redis: Any,
        *,
        per_second: float = REQUESTS_PER_SECOND,
        max_wait: float = MAX_WAIT_SECONDS,
        redis_timeout: float = REDIS_TIMEOUT_SECONDS,
    ) -> None:
        """`redis`: a redis.asyncio.Redis (eval), or a stand-in in tests."""
        self._redis = redis
        self._interval_ms = round(1000 / per_second)
        self._max_wait_ms = round(max_wait * 1000)
        self._redis_timeout = redis_timeout
        self._local = HostThrottle(per_second, max_wait=max_wait)
        self._degraded = False

    async def wait(self, host: str) -> None:
        try:
            async with asyncio.timeout(self._redis_timeout):
                wait_ms = int(
                    await self._redis.eval(
                        _RESERVE, 1, f"throttle:host:{host}", self._interval_ms, self._max_wait_ms
                    )
                )
        except Exception as error:
            # Never unlimited: this process keeps the limit by itself until Redis is back.
            if not self._degraded:
                log.error("host throttle store unavailable; limiting per process", error=type(error).__name__)
            self._degraded = True
            await self._local.wait(host)
            return
        self._degraded = False
        if wait_ms < 0:
            raise HostBusy(host)
        if wait_ms > 0:
            await asyncio.sleep(wait_ms / 1000)
