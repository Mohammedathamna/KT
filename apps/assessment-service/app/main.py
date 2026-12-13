"""FastAPI application factory."""

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from redis.asyncio import Redis

from app import __version__
from app.api import health, v1
from app.api.jobs import ArqAssessmentQueue, AssessmentQueue
from app.logging import configure_logging
from app.observability import init_sentry
from app.settings import Settings, get_settings

RedisCheck = Callable[[], Awaitable[bool]]

log = structlog.get_logger()


def _redis_check_for(settings: Settings) -> tuple[RedisCheck, Callable[[], Awaitable[None]]]:
    client: Redis = Redis.from_url(str(settings.redis_url), socket_connect_timeout=2, socket_timeout=2)

    async def check() -> bool:
        try:
            return bool(await client.ping())
        except Exception:  # any connection problem means "not ready"
            log.warning("readiness check failed", check="redis")
            return False

    async def close() -> None:
        await client.aclose()

    return check, close


def create_app(
    settings: Settings | None = None,
    redis_check: RedisCheck | None = None,
    queue: AssessmentQueue | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level, settings.app_env)

    init_sentry(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        close: Callable[[], Awaitable[None]] | None = None
        if redis_check is None:
            app.state.redis_check, close = _redis_check_for(settings)
        else:
            app.state.redis_check = redis_check
        pool = None
        if queue is None:
            from arq import create_pool
            from arq.connections import RedisSettings

            pool = await create_pool(RedisSettings.from_dsn(str(settings.redis_url)))
            app.state.queue = ArqAssessmentQueue(pool)
        else:
            app.state.queue = queue
        log.info("assessment service started", version=__version__)
        yield
        if close is not None:
            await close()
        if pool is not None:
            await pool.aclose()

    # Internal service: interactive docs are disabled outside local development.
    is_local = settings.app_env == "local"
    app = FastAPI(
        title="Keep Track Assessment Service",
        version=__version__,
        lifespan=lifespan,
        docs_url="/docs" if is_local else None,
        redoc_url=None,
        openapi_url="/openapi.json" if is_local else None,
    )
    app.include_router(health.router)
    app.include_router(v1.router)
    return app


def get_app() -> FastAPI:
    """Entry point for uvicorn: `uvicorn app.main:get_app --factory`."""
    return create_app()
