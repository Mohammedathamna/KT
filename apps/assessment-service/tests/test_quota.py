"""PageSpeed quota protection, Level 0 (ASSESSMENT_ENGINE_EVOLUTION.md)."""

from datetime import UTC, datetime

from app.api.schemas import Use
from app.quota.pagespeed import PageSpeedQuota

NOW = datetime(2026, 12, 13, tzinfo=UTC)


class FakeRedis:
    """Runs the two Lua scripts of the quota module in Python."""

    def __init__(self) -> None:
        self.values: dict[str, int] = {}
        self.flags: set[str] = set()

    async def eval(self, script: str, numkeys: int, *args: object) -> object:
        keys = [str(item) for item in args[:numkeys]]
        argv = args[numkeys:]
        if "return -1" in script:
            total, used = self.values.get(keys[0], 0), self.values.get(keys[1], 0)
            if total >= int(argv[0]) or used >= int(argv[1]):  # type: ignore[call-overload]
                return -1
            self.values[keys[1]] = used + 1
            self.values[keys[0]] = total + 1
            return total + 1
        self.values[keys[0]] = self.values.get(keys[0], 0) + 1
        return 1  # per-second window: always free in tests

    async def incr(self, name: str) -> int:
        self.values[name] = self.values.get(name, 0) + 1
        return self.values[name]

    async def expire(self, name: str, time: int) -> bool:
        return True

    async def set(self, name: str, value: str, *, ex: int | None = None, nx: bool = False) -> bool | None:
        if nx and name in self.flags:
            return None
        self.flags.add(name)
        return True

    async def get(self, name: str) -> bytes | str | None:
        return None


async def test_public_traffic_cannot_use_the_whole_quota() -> None:
    redis = FakeRedis()
    quota = PageSpeedQuota(redis, daily_quota=100, per_second=3)
    granted = [await quota.acquire(Use.PUBLIC, now=NOW) for _ in range(80)]
    assert granted.count(True) == 60
    assert await quota.acquire(Use.STAFF, now=NOW)  # staff keeps priority


async def test_staff_stops_at_the_daily_quota() -> None:
    redis = FakeRedis()
    quota = PageSpeedQuota(redis, daily_quota=10, per_second=3)
    granted = [await quota.acquire(Use.STAFF, now=NOW) for _ in range(12)]
    assert granted.count(True) == 9  # 90% for staff


async def test_alerts_once_per_level() -> None:
    redis = FakeRedis()
    quota = PageSpeedQuota(redis, daily_quota=20, per_second=3)
    for _ in range(18):
        await quota.acquire(Use.STAFF, now=NOW)
    assert redis.flags == {"psi:alert:2026-12-13:50", "psi:alert:2026-12-13:80"}


async def test_errors_are_counted_per_code() -> None:
    redis = FakeRedis()
    quota = PageSpeedQuota(redis, daily_quota=20, per_second=3)
    await quota.record_error("QUOTA", now=NOW)
    await quota.record_error("QUOTA", now=NOW)
    assert redis.values["psi:day:2026-12-13:errors:QUOTA"] == 2
