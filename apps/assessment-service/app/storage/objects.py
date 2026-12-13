"""Raw output storage in S3-compatible object storage (decision 0012, item 7).

Only one operation is needed (put an object), so the request is signed here with AWS
Signature Version 4 instead of adding a full SDK. It talks only to `s3_endpoint` from the
settings (path-style URLs), never to an address from a user.
"""

import gzip
import hashlib
import hmac
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import quote, urlsplit

import httpx2

from app.settings import Settings

TIMEOUT_SECONDS = 20.0


class StorageError(Exception):
    pass


@dataclass(frozen=True)
class StoredObject:
    key: str
    sha256: str
    """SHA-256 of the stored (compressed) bytes."""
    size_bytes: int
    expires_at: datetime


class ObjectStorage:
    def __init__(self, settings: Settings, transport: httpx2.AsyncBaseTransport | None = None) -> None:
        if settings.s3_endpoint is None or settings.s3_access_key is None or settings.s3_secret_key is None:
            raise ValueError("object storage is not configured")
        self._endpoint = str(settings.s3_endpoint).rstrip("/")
        self._region = settings.s3_region
        self._bucket = settings.s3_bucket
        self._access_key = settings.s3_access_key.get_secret_value()
        self._secret_key = settings.s3_secret_key.get_secret_value()
        self._retention = timedelta(days=settings.artifact_retention_days)
        self._transport = transport

    async def ensure_bucket(self, *, now: datetime | None = None) -> bool:
        """Creates the bucket when it does not exist. False when the provider refuses (for
        example when buckets are managed outside the app): the worker then logs a warning."""
        headers = self._signed_headers("PUT", None, b"", now or datetime.now(UTC), {})
        async with httpx2.AsyncClient(
            transport=self._transport, timeout=TIMEOUT_SECONDS, trust_env=False
        ) as client:
            try:
                response = await client.put(f"{self._endpoint}/{self._bucket}", content=b"", headers=headers)
            except httpx2.HTTPError:
                return False
        # 409: the bucket already exists (BucketAlreadyOwnedByYou or BucketAlreadyExists).
        return response.status_code < 300 or response.status_code == 409

    async def put_gzip_json(self, key: str, raw: bytes, *, now: datetime | None = None) -> StoredObject:
        """Stores `raw` (JSON) gzip-compressed under `key`."""
        body = gzip.compress(raw, compresslevel=6, mtime=0)
        moment = now or datetime.now(UTC)
        headers = self._signed_headers(
            "PUT",
            key,
            body,
            moment,
            {"content-type": "application/json", "content-encoding": "gzip"},
        )
        url = f"{self._endpoint}/{self._bucket}/{_encode_key(key)}"
        async with httpx2.AsyncClient(
            transport=self._transport, timeout=TIMEOUT_SECONDS, trust_env=False
        ) as client:
            try:
                response = await client.put(url, content=body, headers=headers)
            except httpx2.HTTPError as error:
                raise StorageError(f"storage unreachable: {type(error).__name__}") from error
        if response.status_code >= 300:
            raise StorageError(f"storage refused the object: HTTP {response.status_code}")
        return StoredObject(
            key=key,
            sha256=hashlib.sha256(body).hexdigest(),
            size_bytes=len(body),
            expires_at=moment + self._retention,
        )

    def _signed_headers(
        self, method: str, key: str | None, body: bytes, moment: datetime, extra: dict[str, str]
    ) -> dict[str, str]:
        amz_date = moment.strftime("%Y%m%dT%H%M%SZ")
        date = moment.strftime("%Y%m%d")
        payload_hash = hashlib.sha256(body).hexdigest()
        host = urlsplit(self._endpoint).netloc
        headers = {
            **{name.lower(): value for name, value in extra.items()},
            "host": host,
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": amz_date,
        }
        signed_names = sorted(headers)
        canonical_headers = "".join(f"{name}:{headers[name].strip()}\n" for name in signed_names)
        canonical_request = "\n".join(
            [
                method,
                f"{_path_prefix(self._endpoint)}/{self._bucket}" + (f"/{_encode_key(key)}" if key else ""),
                "",
                canonical_headers,
                ";".join(signed_names),
                payload_hash,
            ]
        )
        scope = f"{date}/{self._region}/s3/aws4_request"
        string_to_sign = "\n".join(
            ["AWS4-HMAC-SHA256", amz_date, scope, hashlib.sha256(canonical_request.encode()).hexdigest()]
        )
        signing_key = _hmac(f"AWS4{self._secret_key}".encode(), date)
        for part in (self._region, "s3", "aws4_request"):
            signing_key = _hmac(signing_key, part)
        signature = hmac.new(signing_key, string_to_sign.encode(), hashlib.sha256).hexdigest()
        headers["authorization"] = (
            f"AWS4-HMAC-SHA256 Credential={self._access_key}/{scope}, "
            f"SignedHeaders={';'.join(signed_names)}, Signature={signature}"
        )
        del headers["host"]  # set by the HTTP client from the URL (same value)
        return headers


def _hmac(key: bytes, message: str) -> bytes:
    return hmac.new(key, message.encode(), hashlib.sha256).digest()


def _encode_key(key: str) -> str:
    return quote(key, safe="/-_.~")


def _path_prefix(endpoint: str) -> str:
    return urlsplit(endpoint).path.rstrip("/")
