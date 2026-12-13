"""Request and result models of the internal API (ARCHITECTURE.md 5.2 and 5.5).

These models are the contract with the web app: they are exported to openapi.json and the
TypeScript types in packages/assessment-contract are generated from it. The same
`AssessmentResult` is the body of the signed callback and of GET /v1/assessments/{id}.
"""

from datetime import datetime
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.findings.model import Category, Finding
from app.findings.scoring import CategoryStatus

Check = Literal["pagespeed", "html", "links", "technology", "security_headers"]
ALL_CHECKS: tuple[Check, ...] = ("pagespeed", "html", "links", "technology", "security_headers")


class Use(StrEnum):
    """Who asked: decides the PageSpeed budget (ASSESSMENT_ENGINE_EVOLUTION.md, Level 0)."""

    PUBLIC = "public"
    STAFF = "staff"


class AssessmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessment_id: UUID
    url: str = Field(min_length=1, max_length=2048)
    locale: Literal["en", "ar"]
    use: Use = Use.PUBLIC
    checks: list[Check] = Field(default_factory=lambda: list(ALL_CHECKS), min_length=1)


class JobStatus(StrEnum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    SCORED = "SCORED"
    FAILED = "FAILED"
    NOT_FOUND = "NOT_FOUND"


class FailureCode(StrEnum):
    URL_INVALID = "URL_INVALID"
    URL_BLOCKED = "URL_BLOCKED"
    DNS_NO_ADDRESS = "DNS_NO_ADDRESS"
    UNREACHABLE = "UNREACHABLE"
    TIMEOUT = "TIMEOUT"
    TLS_ERROR = "TLS_ERROR"
    TOO_MANY_REDIRECTS = "TOO_MANY_REDIRECTS"
    PROTOCOL_ERROR = "PROTOCOL_ERROR"
    NOT_HTML = "NOT_HTML"
    INTERNAL_ERROR = "INTERNAL_ERROR"


class AcceptedResponse(BaseModel):
    assessment_id: UUID
    status: Literal[JobStatus.QUEUED]


class UrlCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str = Field(min_length=1, max_length=2048)


class UrlCheckResponse(BaseModel):
    ok: bool
    normalized_url: str | None = None
    code: str | None = None
    """Rejection code from the URL guard when `ok` is false."""


class CategoryResult(BaseModel):
    category: Category
    score: int | None = Field(ge=0, le=100)
    weight: int
    status: CategoryStatus


class Limitations(BaseModel):
    """What was and was not checked: shown to the visitor (UX specification section 7)."""

    checked: list[Check]
    unavailable: list[Check] = Field(default_factory=list)
    """Checks that were planned but could not be completed."""
    notes: list[str] = Field(default_factory=list)
    """Stable codes, for example `psi_budget_exhausted`, `links_partial`, `html_truncated`."""


class Signals(BaseModel):
    """Measurements for engine decisions (ASSESSMENT_ENGINE_EVOLUTION.md section 3)."""

    psi_mobile_ms: int | None = None
    psi_desktop_ms: int | None = None
    psi_errors: list[str] = Field(default_factory=list)
    lab_lcp_ms: float | None = None
    field_lcp_ms: float | None = None
    field_source: Literal["url", "origin"] | None = None
    hosting_country: str | None = Field(default=None, min_length=2, max_length=2)
    lighthouse_version: str | None = None


class Artifact(BaseModel):
    kind: Literal["pagespeed_mobile", "pagespeed_desktop"]
    storage_key: str
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    size_bytes: int = Field(ge=0)
    expires_at: datetime


class AssessmentResult(BaseModel):
    assessment_id: UUID
    attempt: int = Field(ge=1)
    """Delivery attempt of the callback: the web app stores each result once."""
    status: Literal[JobStatus.SCORED, JobStatus.FAILED]
    failure_code: FailureCode | None = None
    input_url: str
    final_url: str | None = None
    engine_version: str
    scoring_version: str
    measured_at: datetime
    overall_score: int | None = Field(default=None, ge=0, le=100)
    is_partial: bool = False
    categories: list[CategoryResult] = Field(default_factory=list)
    findings: list[Finding] = Field(default_factory=list)
    limitations: Limitations
    signals: Signals = Field(default_factory=Signals)
    artifacts: list[Artifact] = Field(default_factory=list)


class StatusResponse(BaseModel):
    assessment_id: UUID
    status: JobStatus
    result: AssessmentResult | None = None
