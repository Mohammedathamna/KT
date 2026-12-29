"""Version 1 of the internal API (ARCHITECTURE.md 5.2). Every route requires the service token."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel

from app.api.jobs import AssessmentQueue
from app.api.schemas import (
    AcceptedResponse,
    AssessmentRequest,
    JobStatus,
    StatusResponse,
    UrlCheckRequest,
    UrlCheckResponse,
)
from app.security.safe_http import FetchFailed, system_resolver
from app.security.service_auth import require_service_token
from app.security.url_guard import UrlRejected, check_address, normalize_url

router = APIRouter(prefix="/v1", tags=["v1"], dependencies=[Depends(require_service_token)])


class PingResponse(BaseModel):
    status: Literal["ok"]


def get_queue(request: Request) -> AssessmentQueue:
    queue: AssessmentQueue = request.app.state.queue
    return queue


Queue = Annotated[AssessmentQueue, Depends(get_queue)]


@router.get("/ping", response_model=PingResponse)
async def ping() -> PingResponse:
    """Lets the web app confirm that its token is accepted."""
    return PingResponse(status="ok")


@router.post("/assessments", status_code=status.HTTP_202_ACCEPTED, response_model=AcceptedResponse)
async def create_assessment(body: AssessmentRequest, queue: Queue) -> AcceptedResponse:
    """Accepts a job. The URL is checked again by the worker before any request."""
    await queue.enqueue(body)
    return AcceptedResponse(assessment_id=body.assessment_id, status=JobStatus.QUEUED)


@router.get("/assessments/{assessment_id}", response_model=StatusResponse)
async def get_assessment(assessment_id: UUID, queue: Queue) -> StatusResponse:
    """Job status and, when finished, the result (fallback when a callback is lost)."""
    return await queue.status(assessment_id)


@router.post(
    "/url-check",
    response_model=UrlCheckResponse,
    responses={503: {"description": "DNS gave no answer: the address could not be checked now."}},
)
async def url_check(body: UrlCheckRequest) -> UrlCheckResponse:
    """Checks a URL and its DNS addresses without fetching anything (used by the form)."""
    try:
        target = normalize_url(body.url)
        addresses = await system_resolver(target.host, target.port)
        if not addresses:
            raise UrlRejected("DNS_NO_ADDRESS")
        for address in addresses:
            check_address(address)
    except UrlRejected as error:
        return UrlCheckResponse(ok=False, code=error.code)
    except FetchFailed as error:
        # Not the visitor's mistake. The web app accepts the form; the worker checks again.
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail=error.code) from error
    return UrlCheckResponse(ok=True, normalized_url=target.url)
