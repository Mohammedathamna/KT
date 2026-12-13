"""PageSpeed Insights quota protection, Level 0 (ASSESSMENT_ENGINE_EVOLUTION.md).

All counters are in the assessment service's Redis, shared by every worker:
- a per-second window keeps all workers below Google's per-second limit;
- daily budgets per use: public 60%, staff 90% (staff may use the 30% reserved for it and
  the 10% reserve), so public traffic can never use the whole quota;
- log alerts at 50%, 80% and 95% of the daily quota (once per day per level);
- counters of errors by code, for the throttling signal.
When a budget is used up, `acquire` returns False and the caller marks the PageSpeed
categories unavailable: a score is never estimated.
"""

import asyncio
import time
from datetime import UTC, datetime
from typing import Any

import structlog

from app.api.schemas import Use

log = structlog.get_logger()

BUDGET_SHARE = {Use.PUBLIC: 0.60, Use.STAFF: 0.90}
ALERT_LEVELS = (50, 80, 95)
COUNTER_TTL_SECONDS = 3 * 24 * 3600
MAX_WAIT_SECONDS = 30.0

# Atomically: refuse when the use's budget or the whole quota is reached, otherwise count it.
_ACQUIRE = """
local total = tonumber(redis.call("GET", KEYS[1]) or "0")
local used = tonumber(redis.call("GET", KEYS[2]) or "0")
if total >= tonumber(ARGV[1]) or used >= tonumber(ARGV[2]) then
  return -1
end
redis.call("INCR", KEYS[2])
redis.call("EXPIRE", KEYS[2], ARGV[3])
local now = redis.call("INCR", KEYS[1])
redis.call("EXPIRE", KEYS[1], ARGV[3])
return now
"""

_PER_SECOND = """
local count = redis.call("INCR", KEYS[1])
if count == 1 then redis.call("PEXPIRE", KEYS[1], 2000) end
return count
"""


class PageSpeedQuota:
    def __init__(self, redis: Any, *, daily_quota: int, per_second: int) -> None:
        """`redis`: a redis.asyncio.Redis (eval, incr, expire, set), or a stand-in in tests."""
        self._redis = redis
        self._daily_quota = daily_quota
        self._per_second = per_second

    async def acquire(self, use: Use, *, now: datetime | None = None) -> bool:
        """Counts one PageSpeed request against the budgets. False when a budget is used up."""
        day = (now or datetime.now(UTC)).strftime("%Y-%m-%d")
        budget = int(self._daily_quota * BUDGET_SHARE[use])
        total = int(
            await self._redis.eval(
                _ACQUIRE,
                2,
                f"psi:day:{day}:total",
                f"psi:day:{day}:{use.value}",
                self._daily_quota,
                budget,
                COUNTER_TTL_SECONDS,
            )
        )
        if total < 0:
            log.warning("pagespeed budget used up", use=use.value, day=day)
            return False
        await self._alert_if_needed(day, total)
        await self._wait_for_slot()
        return True

    async def record_error(self, code: str, *, now: datetime | None = None) -> None:
        day = (now or datetime.now(UTC)).strftime("%Y-%m-%d")
        key = f"psi:day:{day}:errors:{code}"
        await self._redis.incr(key)
        await self._redis.expire(key, COUNTER_TTL_SECONDS)

    async def _alert_if_needed(self, day: str, total: int) -> None:
        percent = total * 100 / self._daily_quota
        for level in ALERT_LEVELS:
            if percent >= level and await self._redis.set(
                f"psi:alert:{day}:{level}", "1", ex=COUNTER_TTL_SECONDS, nx=True
            ):
                # Logged at error level so Sentry reaches the team (SECURITY.md 11).
                log.error("pagespeed quota alert", level_percent=level, used=total, quota=self._daily_quota)

    async def _wait_for_slot(self) -> None:
        deadline = time.monotonic() + MAX_WAIT_SECONDS
        while True:
            second = int(time.time())
            count = int(await self._redis.eval(_PER_SECOND, 1, f"psi:second:{second}"))
            if count <= self._per_second or time.monotonic() > deadline:
                return
            await asyncio.sleep(max(0.05, second + 1 - time.time()))
