import pytest
from pydantic import SecretStr, ValidationError

from tests.conftest import make_settings


def test_valid_settings() -> None:
    settings = make_settings()
    assert settings.app_env == "local"
    assert settings.sentry_dsn is None


def test_short_token_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make_settings(service_token=SecretStr("short"))


def test_same_secret_both_directions_rejected_outside_local() -> None:
    same = SecretStr("s" * 40)
    with pytest.raises(ValidationError, match="must differ"):
        make_settings(app_env="production", service_token=same, callback_secret=same)


def test_secret_values_are_not_in_validation_errors() -> None:
    secret = "do-not-print-me"
    with pytest.raises(ValidationError) as error:
        make_settings(service_token=SecretStr(secret))
    assert secret not in str(error.value)


def test_secret_values_are_hidden_in_repr() -> None:
    settings = make_settings()
    assert "t" * 40 not in repr(settings)


def test_sentry_is_disabled_without_dsn() -> None:
    from app.observability import init_sentry

    assert init_sentry(make_settings()) is False


def test_pagespeed_key_is_required_outside_local() -> None:
    with pytest.raises(ValueError, match="pagespeed_api_key"):
        make_settings(app_env="production", callback_secret=SecretStr("d" * 40))


def test_storage_settings_go_together() -> None:
    with pytest.raises(ValueError, match="s3_endpoint"):
        make_settings(s3_endpoint="http://localhost:9000")
    assert make_settings().storage_enabled is False


def test_scanner_page_must_be_https_outside_local() -> None:
    production = {
        "app_env": "production",
        "callback_secret": SecretStr("d" * 40),
        "pagespeed_api_key": SecretStr("k" * 30),
    }
    with pytest.raises(ValueError, match="scanner_info_url"):
        make_settings(**production)
    settings = make_settings(**production, scanner_info_url="https://example.test/en/scanner")
    assert settings.app_env == "production"
