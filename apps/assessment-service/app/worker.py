"""Arq worker for assessment jobs (ARCHITECTURE.md 5.3 and 5.5).

Run with: `arq app.worker.WorkerSettings`. One job per assessment, with the assessment ID as
the job ID, so the same assessment is never queued twice. The job runs the pipeline, keeps
the result in Redis for 24 hours (for GET /v1/assessments/{id}) and delivers it to the web
app with a signed callback.
"""

from typing import Any, ClassVar

import structlog
from arq import cron
from arq.connections import RedisSettings
from redis.asyncio import Redis

from app import __version__
from app.api.schemas import AssessmentRequest
from app.delivery.callback import deliver
from app.logging import configure_logging
from app.observability import init_sentry
from app.pipeline.run import Dependencies, run_assessment
from app.quota.pagespeed import PageSpeedQuota
from app.security.safe_http import SafeHttpClient, user_agent
from app.security.throttle import SharedHostThrottle
from app.settings import get_settings
from app.storage.objects import ObjectStorage, StorageError

log = structlog.get_logger()

QUEUE_NAME = "assessment"
RESULT_SECONDS = 24 * 3600


async def heartbeat(ctx: dict[str, Any]) -> dict[str, bool]:
    log.debug("heartbeat")
    return {"ok": True}


async def assess(ctx: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    request = AssessmentRequest.model_validate(payload)
    structlog.contextvars.bind_contextvars(assessment_id=str(request.assessment_id))
    try:
        result = await run_assessment(request, ctx["deps"])
        await deliver(result, ctx["deps"].settings)
        return result.model_dump(mode="json")
    finally:
        structlog.contextvars.unbind_contextvars("assessment_id")


async def delete_expired_raw_output(ctx: dict[str, Any]) -> dict[str, int]:
    """Daily: deletes raw output older than `artifact_retention_days` (DATABASE.md section 7)."""
    storage = ctx["deps"].storage
    if storage is None:
        return {"deleted": 0}
    try:
        deleted = await storage.delete_expired()
    except StorageError as error:
        # An error, so it reaches Sentry; the next run tries again.
        log.error("expired raw output not deleted", error=str(error))
        return {"deleted": 0}
    log.info("expired raw output deleted", deleted=deleted)
    return {"deleted": deleted}


async def startup(ctx: dict[str, Any]) -> None:
    settings = get_settings()
    configure_logging(settings.log_level, settings.app_env)
    init_sentry(settings)
    redis: Redis = ctx["redis"]
    # One for the process: concurrent assessments of a website share its request limit.
    throttle = SharedHostThrottle(redis)
    ctx["deps"] = Dependencies(
        settings=settings,
        quota=PageSpeedQuota(
            redis, daily_quota=settings.pagespeed_daily_quota, per_second=settings.pagespeed_per_second
        ),
        storage=ObjectStorage(settings) if settings.storage_enabled else None,
        client_factory=lambda: SafeHttpClient(
            user_agent=user_agent(str(settings.scanner_info_url)), throttle=throttle
        ),
    )
    storage = ctx["deps"].storage
    if storage is not None and not await storage.ensure_bucket():
        log.warning("raw output bucket is not available; raw output will not be kept")
    log.info(
        "assessment worker started",
        version=__version__,
        pagespeed_key=settings.pagespeed_api_key is not None,
        storage=settings.storage_enabled,
        country_database=settings.dbip_country_path is not None,
    )


async def shutdown(ctx: dict[str, Any]) -> None:
    log.info("assessment worker stopped")


class WorkerSettings:
    functions: ClassVar[list[Any]] = [heartbeat, assess]
    cron_jobs: ClassVar[list[Any]] = [
        cron(heartbeat, second=0, run_at_startup=False),
        # Also at startup, so a machine that is off at night still cleans up.
        cron(delete_expired_raw_output, hour=3, minute=15, run_at_startup=True),
    ]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(str(get_settings().redis_url))
    queue_name = QUEUE_NAME
    max_jobs = 4
    # Pipeline (120 s) plus result delivery with its retries (about 2 minutes).
    job_timeout = 300
    keep_result = RESULT_SECONDS
    # For the container health check (`arq --check`): the default record is only hourly.
    health_check_interval = 60
    max_tries = 1
