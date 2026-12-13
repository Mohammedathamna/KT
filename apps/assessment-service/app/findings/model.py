"""Findings: what the assessment found, with evidence (docs/DATABASE.md 4.3)."""

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class Category(StrEnum):
    PERFORMANCE = "PERFORMANCE"
    SEO = "SEO"
    ACCESSIBILITY = "ACCESSIBILITY"
    MOBILE = "MOBILE"
    TECHNICAL_QUALITY = "TECHNICAL_QUALITY"
    SECURITY = "SECURITY"
    """Reported separately, never scored."""
    TECHNOLOGY = "TECHNOLOGY"
    """Informational, never scored."""


SCORED_CATEGORIES = (
    Category.PERFORMANCE,
    Category.SEO,
    Category.ACCESSIBILITY,
    Category.MOBILE,
    Category.TECHNICAL_QUALITY,
)


class Severity(StrEnum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    INFO = "INFO"


class Text(BaseModel):
    """The same text in both languages."""

    model_config = ConfigDict(frozen=True)

    en: str = Field(min_length=1)
    ar: str = Field(min_length=1)


class Finding(BaseModel):
    model_config = ConfigDict(frozen=True)

    code: str = Field(pattern=r"^[a-z_]+\.[a-z0-9_]+$")
    """Stable rule ID, for example `seo.missing_meta_description`."""
    category: Category
    severity: Severity
    title: Text
    description: Text
    source: str
    """The collector that measured it: pagespeed, html, links, technology, security_headers."""
    evidence: dict[str, Any] = Field(default_factory=dict)
    """Measured values, affected URLs and the tool. Never personal data."""
