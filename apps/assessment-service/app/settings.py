"""Service configuration, validated at startup (docs/SECURITY.md section 9).

The service refuses to start with missing or invalid configuration.
Secret values never appear in error messages or logs.
"""

from functools import lru_cache
from typing import Literal

from pydantic import Field, HttpUrl, RedisDsn, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # env_ignore_empty: an empty value (e.g. "SENTRY_DSN=") counts as unset, so optional
    # settings fall back to their default instead of failing URL validation.
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore", env_ignore_empty=True
    )

    app_env: Literal["local", "staging", "production"] = "local"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # Redis used by the assessment queue only. Separate from the web app's Redis.
    redis_url: RedisDsn

    # Token the web app must send in the Authorization header.
    service_token: SecretStr = Field(min_length=32)
    # HMAC secret used to sign result callbacks to the web app (milestone M4).
    callback_secret: SecretStr = Field(min_length=32)
    # Base URL of the web app's internal API for callbacks.
    web_app_internal_url: HttpUrl

    sentry_dsn: HttpUrl | None = None

    @model_validator(mode="after")
    def _secrets_differ_outside_local(self) -> "Settings":
        if (
            self.app_env != "local"
            and self.service_token.get_secret_value() == self.callback_secret.get_secret_value()
        ):
            raise ValueError("callback_secret must differ from service_token (one secret per direction)")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # values come from the environment
