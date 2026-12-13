"""Raw output storage: S3 Signature Version 4 PUT (decision 0012, item 7)."""

import gzip
import hashlib
from datetime import UTC, datetime

import httpx2
import pytest
from pydantic import SecretStr

from app.storage.objects import ObjectStorage, StorageError
from tests.conftest import make_settings

NOW = datetime(2026, 12, 13, 12, 0, 0, tzinfo=UTC)


def storage(handler: object) -> ObjectStorage:
    settings = make_settings(
        s3_endpoint="http://localhost:9000",
        s3_access_key=SecretStr("minio-access"),
        s3_secret_key=SecretStr("minio-secret-value"),
    )
    return ObjectStorage(settings, transport=httpx2.MockTransport(handler))  # type: ignore[arg-type]


async def test_puts_a_signed_gzip_object() -> None:
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200)

    stored = await storage(handler).put_gzip_json(
        "assessments/abc/pagespeed-mobile.json.gz", b'{"a":1}', now=NOW
    )
    request = seen[0]
    assert request.method == "PUT"
    assert (
        str(request.url)
        == "http://localhost:9000/keep-track-assessments/assessments/abc/pagespeed-mobile.json.gz"
    )
    assert gzip.decompress(request.content) == b'{"a":1}'
    assert request.headers["x-amz-content-sha256"] == hashlib.sha256(request.content).hexdigest()
    assert request.headers["x-amz-date"] == "20261213T120000Z"
    authorization = request.headers["authorization"]
    assert authorization.startswith(
        "AWS4-HMAC-SHA256 Credential=minio-access/20261213/us-east-1/s3/aws4_request, "
    )
    assert "SignedHeaders=content-encoding;content-type;host;x-amz-content-sha256;x-amz-date" in authorization
    assert "minio-secret-value" not in authorization
    assert stored.sha256 == hashlib.sha256(request.content).hexdigest()
    assert stored.expires_at.isoformat() == "2027-03-13T12:00:00+00:00"


async def test_creates_the_bucket_or_accepts_an_existing_one() -> None:
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(409)

    assert await storage(handler).ensure_bucket(now=NOW)
    assert str(seen[0].url) == "http://localhost:9000/keep-track-assessments"
    assert not await storage(lambda request: httpx2.Response(403)).ensure_bucket(now=NOW)


async def test_refusals_are_errors() -> None:
    with pytest.raises(StorageError):
        await storage(lambda request: httpx2.Response(403)).put_gzip_json("k", b"{}", now=NOW)
