"""The assessment queue as the API sees it: Arq in production, a fake in tests."""

from typing import Any, Protocol
from uuid import UUID

from arq.connections import ArqRedis
from arq.jobs import Job
from arq.jobs import JobStatus as ArqJobStatus

from app.api.schemas import AssessmentRequest, AssessmentResult, JobStatus, StatusResponse

QUEUE_NAME = "assessment"


class AssessmentQueue(Protocol):
    async def enqueue(self, request: AssessmentRequest) -> None: ...
    async def status(self, assessment_id: UUID) -> StatusResponse: ...


class ArqAssessmentQueue:
    def __init__(self, redis: ArqRedis) -> None:
        self._redis = redis

    async def enqueue(self, request: AssessmentRequest) -> None:
        # The assessment ID is the job ID: a repeated request for the same assessment is
        # ignored by Arq while the first job or its result exists.
        await self._redis.enqueue_job(
            "assess",
            request.model_dump(mode="json"),
            _job_id=str(request.assessment_id),
            _queue_name=QUEUE_NAME,
        )

    async def status(self, assessment_id: UUID) -> StatusResponse:
        job = Job(str(assessment_id), self._redis, _queue_name=QUEUE_NAME)
        state = await job.status()
        if state is ArqJobStatus.not_found:
            return StatusResponse(assessment_id=assessment_id, status=JobStatus.NOT_FOUND)
        if state in (ArqJobStatus.deferred, ArqJobStatus.queued):
            return StatusResponse(assessment_id=assessment_id, status=JobStatus.QUEUED)
        if state is ArqJobStatus.in_progress:
            return StatusResponse(assessment_id=assessment_id, status=JobStatus.RUNNING)
        info = await job.result_info()
        payload: Any = info.result if info is not None and info.success else None
        if not isinstance(payload, dict):
            return StatusResponse(assessment_id=assessment_id, status=JobStatus.FAILED)
        result = AssessmentResult.model_validate(payload)
        return StatusResponse(
            assessment_id=assessment_id, status=JobStatus(result.status.value), result=result
        )
