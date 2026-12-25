"""Raw output storage in S3-compatible object storage (decision 0012, item 7).

Only a few operations are needed (put, list and delete), so requests are signed here with
AWS Signature Version 4 instead of adding a full SDK. It talks only to `s3_endpoint` from the
settings (path-style URLs), never to an address from a user.
"""

import gzip
import hashlib
import hmac
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import quote, urlsplit
from xml.etree import ElementTree

import httpx2

from app.settings import Settings

TIMEOUT_SECONDS = 20.0
RAW_OUTPUT_PREFIX = "assessments/"
"""Every raw output key starts with this; the cleanup never looks at anything else."""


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

    async def delete_expired(self, *, now: datetime | None = None, limit: int = 1000) -> int:
        """Deletes raw output older than the retention period, at most `limit` files in one
        run. Returns how many were deleted. The age is the storage's own upload time."""
        moment = now or datetime.now(UTC)
        async with httpx2.AsyncClient(
            transport=self._transport, timeout=TIMEOUT_SECONDS, trust_env=False
        ) as client:
            keys = await self._keys_older_than(client, moment - self._retention, moment, limit)
            for key in keys:
                headers = self._signed_headers("DELETE", key, b"", moment, {})
                await _send(client, "DELETE", self._url(key), headers, allowed=(404,))
        return len(keys)

    async def _keys_older_than(
        self, client: httpx2.AsyncClient, cutoff: datetime, moment: datetime, limit: int
    ) -> list[str]:
        keys: list[str] = []
        token: str | None = None
        while True:
            query = {"list-type": "2", "prefix": RAW_OUTPUT_PREFIX}
            if token:
                query["continuation-token"] = token
            headers = self._signed_headers("GET", None, b"", moment, {}, query)
            response = await _send(client, "GET", f"{self._url(None)}?{_encode_query(query)}", headers)
            page, token = _parse_listing(response.content)
            for key, modified in page:
                if modified < cutoff and key.startswith(RAW_OUTPUT_PREFIX):
                    keys.append(key)
                    if len(keys) >= limit:
                        return keys
            if token is None:
                return keys

    def _url(self, key: str | None) -> str:
        return f"{self._endpoint}/{self._bucket}" + (f"/{_encode_key(key)}" if key else "")

    def _signed_headers(
        self,
        method: str,
        key: str | None,
        body: bytes,
        moment: datetime,
        extra: dict[str, str],
        query: dict[str, str] | None = None,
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
                _encode_query(query or {}),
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


def _encode_query(query: dict[str, str]) -> str:
    """The canonical query string of Signature Version 4: sorted, everything reserved encoded."""
    return "&".join(f"{quote(k, safe='-_.~')}={quote(v, safe='-_.~')}" for k, v in sorted(query.items()))


async def _send(
    client: httpx2.AsyncClient, method: str, url: str, headers: dict[str, str], allowed: tuple[int, ...] = ()
) -> httpx2.Response:
    try:
        response = await client.request(method, url, headers=headers)
    except httpx2.HTTPError as error:
        raise StorageError(f"storage unreachable: {type(error).__name__}") from error
    if response.status_code >= 300 and response.status_code not in allowed:
        raise StorageError(f"storage refused {method}: HTTP {response.status_code}")
    return response


def _parse_listing(xml: bytes) -> tuple[list[tuple[str, datetime]], str | None]:
    """Keys with their upload time, and the token of the next page (ListObjectsV2)."""
    if b"<!DOCTYPE" in xml:  # A listing never has one; entity attacks need it.
        raise StorageError("storage returned an unreadable listing")
    try:
        root = ElementTree.fromstring(xml)  # noqa: S314  # own storage, and no DTD (checked above)
        objects = [
            (item.findtext("{*}Key", ""), datetime.fromisoformat(item.findtext("{*}LastModified", "")))
            for item in root.findall("{*}Contents")
        ]
    except (ElementTree.ParseError, ValueError) as error:
        raise StorageError("storage returned an unreadable listing") from error
    truncated = root.findtext("{*}IsTruncated") == "true"
    return objects, (root.findtext("{*}NextContinuationToken") or None) if truncated else None


def _path_prefix(endpoint: str) -> str:
    return urlsplit(endpoint).path.rstrip("/")
