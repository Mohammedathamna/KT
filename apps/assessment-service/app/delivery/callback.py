"""Signed result delivery to the web app (ARCHITECTURE.md 5.5).

`POST {web_app_internal_url}/api/internal/assessments/{id}/result` with:
- `X-KT-Timestamp`: Unix seconds;
- `X-KT-Signature`: `v1=` + hex HMAC-SHA256 of `{timestamp}.{body}` with `callback_secret`.
The web app rejects signatures older than 5 minutes. Retried with backoff; the web app stores
each assessment's result once, so a repeated delivery is harmless. Only this fixed internal
URL is called here, never an address from a user.
"""

import asyncio
import hashlib
import hmac
import time

import httpx2
import structlog

from app.api.schemas import AssessmentResult
from app.settings import Settings

log = structlog.get_logger()

BACKOFF_SECONDS = (2, 5, 15, 30, 60)
TIMEOUT_SECONDS = 10.0


def sign(secret: str, timestamp: int, body: bytes) -> str:
    digest = hmac.new(secret.encode(), f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()
    return f"v1={digest}"


async def deliver(
    result: AssessmentResult,
    settings: Settings,
    *,
    transport: httpx2.AsyncBaseTransport | None = None,
    sleep: object = asyncio.sleep,
) -> bool:
    """Posts the result, retrying with backoff. False when every attempt failed (the web app
    then asks GET /v1/assessments/{id})."""
    base_url = str(settings.web_app_internal_url).rstrip("/")
    url = f"{base_url}/api/internal/assessments/{result.assessment_id}/result"
    secret = settings.callback_secret.get_secret_value()
    async with httpx2.AsyncClient(transport=transport, timeout=TIMEOUT_SECONDS, trust_env=False) as client:
        for attempt, delay in enumerate((0, *BACKOFF_SECONDS), start=1):
            if delay:
                await sleep(delay)  # type: ignore[operator]
            body = result.model_copy(update={"attempt": attempt}).model_dump_json().encode()
            timestamp = int(time.time())
            try:
                response = await client.post(
                    url,
                    content=body,
                    headers={
                        "content-type": "application/json",
                        "x-kt-timestamp": str(timestamp),
                        "x-kt-signature": sign(secret, timestamp, body),
                    },
                )
            except httpx2.HTTPError as error:
                log.warning("result delivery failed", attempt=attempt, error=type(error).__name__)
                continue
            if response.status_code < 300:
                log.info("result delivered", attempt=attempt, status=result.status.value)
                return True
            if 400 <= response.status_code < 500 and response.status_code not in (408, 409, 429):
                # The web app refused this result (invalid or unknown): retrying will not help.
                log.error("result refused by the web app", http_status=response.status_code)
                return False
            log.warning("result delivery failed", attempt=attempt, http_status=response.status_code)
    return False
