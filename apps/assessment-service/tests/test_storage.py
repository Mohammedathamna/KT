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


def listing(*objects: tuple[str, str], token: str | None = None) -> httpx2.Response:
    contents = "".join(
        f"<Contents><Key>{key}</Key><LastModified>{modified}</LastModified></Contents>"
        for key, modified in objects
    )
    more = f"<NextContinuationToken>{token}</NextContinuationToken>" if token else ""
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'
        f"<IsTruncated>{'true' if token else 'false'}</IsTruncated>{more}{contents}</ListBucketResult>"
    )
    return httpx2.Response(200, content=xml.encode())


OLD = "2026-09-13T11:59:59.000Z"  # 91 days and a second before NOW
RECENT = "2026-09-14T12:00:01.000Z"  # a second less than 90 days


async def test_deletes_only_raw_output_past_the_retention_on_every_page() -> None:
    deleted: list[str] = []
    lists: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.method == "DELETE":
            deleted.append(request.url.path)
            return httpx2.Response(404 if "gone" in request.url.path else 204)
        lists.append(request)
        if "continuation-token" in request.url.params:
            return listing(("assessments/c/gone.json.gz", OLD))
        return listing(
            ("assessments/a/old.json.gz", OLD),
            ("assessments/b/recent.json.gz", RECENT),
            ("backups/old.json.gz", OLD),  # never ours, even if the storage ignored the prefix
            token="next/page+1=",
        )

    assert await storage(handler).delete_expired(now=NOW) == 2
    assert deleted == [
        "/keep-track-assessments/assessments/a/old.json.gz",
        "/keep-track-assessments/assessments/c/gone.json.gz",
    ]
    assert lists[0].url.params["prefix"] == "assessments/"
    assert lists[1].url.params["continuation-token"] == "next/page+1="


async def test_deletes_at_most_the_limit_in_one_run() -> None:
    deleted: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.method == "DELETE":
            deleted.append(request.url.path)
            return httpx2.Response(204)
        return listing(*[(f"assessments/{n}/x.json.gz", OLD) for n in range(5)])

    assert await storage(handler).delete_expired(now=NOW, limit=3) == 3
    assert len(deleted) == 3


@pytest.mark.parametrize(
    "answer",
    [
        httpx2.Response(403),
        httpx2.Response(200, content=b"not xml"),
        httpx2.Response(
            200, content=b'<!DOCTYPE x [<!ENTITY e "e">]><ListBucketResult>&e;</ListBucketResult>'
        ),
    ],
)
async def test_cleanup_problems_are_errors(answer: httpx2.Response) -> None:
    with pytest.raises(StorageError):
        await storage(lambda request: answer).delete_expired(now=NOW)


async def test_the_daily_job_reports_a_storage_problem_without_failing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from types import SimpleNamespace

    # Importing the worker reads the settings, and CI has no .env file.
    monkeypatch.setenv("REDIS_URL", "redis://localhost:6379/1")
    monkeypatch.setenv("SERVICE_TOKEN", "t" * 40)
    monkeypatch.setenv("CALLBACK_SECRET", "c" * 40)
    monkeypatch.setenv("WEB_APP_INTERNAL_URL", "http://localhost:3000")
    from app.worker import delete_expired_raw_output

    broken = storage(lambda request: httpx2.Response(500))
    assert await delete_expired_raw_output({"deps": SimpleNamespace(storage=broken)}) == {"deleted": 0}
    assert await delete_expired_raw_output({"deps": SimpleNamespace(storage=None)}) == {"deleted": 0}
