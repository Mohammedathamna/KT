"""Version 1 of the internal API. Every route requires the service token.

Assessment endpoints (POST /v1/assessments, GET /v1/assessments/{id}, POST /v1/url-check)
are added in milestone M4. See docs/ARCHITECTURE.md section 5.2.
"""

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.security.service_auth import require_service_token

router = APIRouter(prefix="/v1", tags=["v1"], dependencies=[Depends(require_service_token)])


class PingResponse(BaseModel):
    status: Literal["ok"]


@router.get("/ping", response_model=PingResponse)
async def ping() -> PingResponse:
    """Lets the web app confirm that its token is accepted."""
    return PingResponse(status="ok")
