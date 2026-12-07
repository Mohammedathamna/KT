from app.logging import redact_processor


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
