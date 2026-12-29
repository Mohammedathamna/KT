import pytest
import sentry_sdk

from app.logging import redact_processor, report_errors


def test_sensitive_keys_are_redacted_at_any_depth() -> None:
    event = {
        "event": "callback sent",
        "token": "abc",
        "Authorization": "Bearer abc",
        "payload": {"email": "owner@example.com", "url": "https://example.com", "nested": {"secret": "x"}},
    }
    result = redact_processor(None, "info", event)
    assert result["token"] == "[redacted]"
    assert result["Authorization"] == "[redacted]"
    assert result["payload"]["email"] == "[redacted]"
    assert result["payload"]["nested"]["secret"] == "[redacted]"
    assert result["payload"]["url"] == "https://example.com"


def test_logged_errors_reach_sentry_without_details(monkeypatch: pytest.MonkeyPatch) -> None:
    sent: list[str] = []
    monkeypatch.setattr(
        sentry_sdk, "capture_message", lambda message, level: sent.append(f"{level}:{message}")
    )
    report_errors(None, "warning", {"event": "a warning"})
    report_errors(
        None, "error", {"event": "pagespeed quota alert", "url": "https://example.com/?email=a@b.c"}
    )
    assert sent == ["error:pagespeed quota alert"]
