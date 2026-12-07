"""Arq worker for assessment jobs.

In M0 it only runs a heartbeat. The assessment pipeline (URL guard, collectors,
normalizer, scoring, signed callback) is added in milestone M4.
Run with: `arq app.worker.WorkerSettings`.
"""

from typing import Any, ClassVar

import structlog
from arq import cron
from arq.connections import RedisSettings

from app import __version__
from app.logging import configure_logging
from app.observability import init_sentry
from app.settings import get_settings

log = structlog.get_logger()


async def heartbeat(ctx: dict[str, Any]) -> dict[str, bool]:
    log.debug("heartbeat")
    return {"ok": True}


async def startup(ctx: dict[str, Any]) -> None:
    settings = get_settings()
    configure_logging(settings.log_level, settings.app_env)
    init_sentry(settings)
    log.info("assessment worker started", version=__version__)


async def shutdown(ctx: dict[str, Any]) -> None:
    log.info("assessment worker stopped")


class WorkerSettings:
    functions: ClassVar[list[Any]] = [heartbeat]
    cron_jobs: ClassVar[list[Any]] = [cron(heartbeat, second=0, run_at_startup=False)]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(str(get_settings().redis_url))
    queue_name = "assessment"
    max_jobs = 4
    job_timeout = 180
