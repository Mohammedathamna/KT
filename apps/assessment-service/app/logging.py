"""Structured JSON logging (docs/SECURITY.md section 11).

Keys that may hold secrets or personal data are replaced before output,
even if they are logged by mistake.
"""

import logging
import sys
from collections.abc import MutableMapping
from typing import Any

import sentry_sdk
import structlog

REDACTED_KEYS = frozenset(
    {
        "password",
        "token",
        "service_token",
        "secret",
        "callback_secret",
        "authorization",
        "cookie",
        "email",
        "signature",
    }
)


def _redact(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            key: "[redacted]" if str(key).lower() in REDACTED_KEYS else _redact(item)
            for key, item in value.items()
        }
    return value


def redact_processor(
    _logger: Any, _method: str, event_dict: MutableMapping[str, Any]
) -> MutableMapping[str, Any]:
    for key in list(event_dict.keys()):
        if key.lower() in REDACTED_KEYS:
            event_dict[key] = "[redacted]"
        else:
            event_dict[key] = _redact(event_dict[key])
    return event_dict


def report_errors(
    _logger: Any, method: str, event_dict: MutableMapping[str, Any]
) -> MutableMapping[str, Any]:
    """Sends logged errors to Sentry (it does nothing when Sentry is off).

    Only the fixed log message and simple numbers and codes: never URLs, page content or an
    error's own text (SECURITY.md sections 11 and 12).
    """
    if method in ("error", "exception", "critical"):
        with sentry_sdk.new_scope() as scope:
            for key in ("level_percent", "error", "assessment_id"):
                if key in event_dict:
                    scope.set_tag(key, str(event_dict[key])[:100])
            sentry_sdk.capture_message(str(event_dict.get("event", "error")), level="error")
    return event_dict


def configure_logging(level: str = "INFO", app_env: str = "local") -> None:
    logging.basicConfig(format="%(message)s", stream=sys.stdout, level=level)
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            redact_processor,
            report_errors,
            structlog.processors.format_exc_info,
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(logging.getLevelNamesMapping()[level]),
        logger_factory=structlog.PrintLoggerFactory(),
        cache_logger_on_first_use=True,
    )
    structlog.contextvars.bind_contextvars(service="assessment-service", env=app_env)
