"""Service configuration, validated at startup (docs/SECURITY.md section 9).

The service refuses to start with missing or invalid configuration.
Secret values never appear in error messages or logs.
"""

from functools import lru_cache
from pathlib import Path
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

    # PageSpeed Insights (decision 0012, items 3 and 10). Without a key, Google's small
    # keyless quota applies: enough for local tests only (required outside local).
    pagespeed_api_key: SecretStr | None = None
    pagespeed_daily_quota: int = Field(default=25_000, ge=1)
    # Google allows about 4 requests per second per project; stay below it.
    pagespeed_per_second: int = Field(default=3, ge=1, le=4)

    # Raw output storage, S3-compatible (MinIO locally). Optional: without it, raw output
    # is not kept and the result says so.
    s3_endpoint: HttpUrl | None = None
    s3_region: str = "us-east-1"
    s3_bucket: str = "keep-track-assessments"
    s3_access_key: SecretStr | None = None
    s3_secret_key: SecretStr | None = None
    artifact_retention_days: int = Field(default=90, ge=1)

    # Public page that explains the scanner; linked from its user agent (SECURITY.md 3.4).
    scanner_info_url: HttpUrl = HttpUrl("http://localhost:3000/en/scanner")

    # DB-IP Lite country database (MMDB), for the hosting-country signal. Optional.
    dbip_country_path: Path | None = None

    @model_validator(mode="after")
    def _secrets_differ_outside_local(self) -> "Settings":
        if (
            self.app_env != "local"
            and self.service_token.get_secret_value() == self.callback_secret.get_secret_value()
        ):
            raise ValueError("callback_secret must differ from service_token (one secret per direction)")
        if self.app_env != "local" and self.pagespeed_api_key is None:
            raise ValueError("pagespeed_api_key is required outside local (decision 0012)")
        if self.app_env != "local" and self.scanner_info_url.scheme != "https":
            raise ValueError("scanner_info_url must be an https:// address outside local")
        s3_values = (self.s3_endpoint, self.s3_access_key, self.s3_secret_key)
        if any(value is not None for value in s3_values) and not all(
            value is not None for value in s3_values
        ):
            raise ValueError("s3_endpoint, s3_access_key and s3_secret_key must be set together")
        return self

    @property
    def storage_enabled(self) -> bool:
        return self.s3_endpoint is not None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # values come from the environment
