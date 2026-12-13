"""Writes the OpenAPI schema to openapi.json.

The TypeScript types in packages/assessment-contract are generated from this file,
and CI fails if either is out of date (docs/ARCHITECTURE.md section 13).
Run: `uv run python -m app.export_openapi`.
"""

import json
from pathlib import Path
from uuid import UUID

from pydantic import SecretStr

from app.api.schemas import AssessmentRequest, StatusResponse
from app.main import create_app
from app.settings import Settings

OUTPUT = Path(__file__).resolve().parent.parent / "openapi.json"


async def _always_ready() -> bool:
    return True


class _NoQueue:
    """Exporting the schema starts no queue (the lifespan does not run)."""

    async def enqueue(self, request: AssessmentRequest) -> None:
        raise NotImplementedError

    async def status(self, assessment_id: UUID) -> StatusResponse:
        raise NotImplementedError


def build_schema() -> dict[str, object]:
    # Placeholder settings: exporting the schema needs no real configuration or connections.
    settings = Settings(
        app_env="local",
        redis_url="redis://localhost:6379/0",
        service_token=SecretStr("x" * 32),
        callback_secret=SecretStr("y" * 32),
        web_app_internal_url="http://localhost:3000",
    )
    return create_app(settings, redis_check=_always_ready, queue=_NoQueue()).openapi()


def main() -> None:
    OUTPUT.write_text(json.dumps(build_schema(), indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    main()
