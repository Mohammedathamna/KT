"""The only HTTP client for addresses that come from users (docs/SECURITY.md section 3).

No other module may create an HTTP client for those addresses: tests/test_http_boundary.py
checks the imports. For each request this module:

1. normalizes and checks the URL (`url_guard.normalize_url`);
2. resolves the hostname itself and checks **every** address (`url_guard.check_address`); a
   DNS server that does not answer is not the same as a name that does not exist;
3. connects to a checked address, keeping the hostname for TLS (SNI and certificate
   check) and the Host header, so DNS cannot change between the check and the connection.
   IPv4 addresses are tried first; when an address cannot be connected to, the next
   checked address is tried, all within the request's time limit;
4. follows redirects itself, at most 5, repeating 1-3 for each one;
5. stops reading at the size limit, accepts only expected content types, and keeps to the
   time limits (connect 5 s, whole request 15 s by default);
6. waits for its turn, so that one host gets at most 2 requests per second (`throttle`). That
   wait has its own limit and does not count as the website being slow.
"""

import asyncio
import socket
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Literal
from urllib.parse import urljoin

import httpx2
import structlog

from app import __version__
from app.security.throttle import HostBusy, HostThrottle, Throttle
from app.security.url_guard import NormalizedUrl, UrlRejected, check_address, normalize_url

log = structlog.get_logger()

USER_AGENT_PRODUCT = f"KeepTrackAssessment/{__version__}"


def user_agent(info_url: str) -> str:
    """User agent that names Keep Track and links to the scanner page (SECURITY.md 3.4)."""
    return f"{USER_AGENT_PRODUCT} (+{info_url})"


MAX_REDIRECTS = 5
DEFAULT_MAX_BYTES = 5 * 1024 * 1024
CONNECT_TIMEOUT_SECONDS = 5.0
REQUEST_TIMEOUT_SECONDS = 15.0
HTML_TYPES = ("text/html", "application/xhtml+xml")
_REDIRECT_STATUSES = {301, 302, 303, 307, 308}

FetchErrorCode = Literal[
    "TIMEOUT",
    "UNREACHABLE",
    "TLS_ERROR",
    "TOO_MANY_REDIRECTS",
    "PROTOCOL_ERROR",
    "THROTTLED",
    "DNS_UNAVAILABLE",
]

Resolver = Callable[[str, int], Awaitable[list[str]]]


class FetchFailed(Exception):  # noqa: N818  # reads as a result: "fetch failed"
    """The request could not be completed (the address itself was allowed)."""

    def __init__(self, code: FetchErrorCode, detail: str = "") -> None:
        super().__init__(f"{code}: {detail}" if detail else code)
        self.code: FetchErrorCode = code


@dataclass(frozen=True)
class Hop:
    url: str
    status: int
    address: str


@dataclass(frozen=True)
class SafeResponse:
    url: str
    """The final URL, after redirects."""
    status: int
    headers: httpx2.Headers
    body: bytes
    address: str
    """The IP address the final response came from."""
    content_type: str
    truncated: bool = False
    """True when the body was longer than the limit and reading stopped."""
    skipped_body: bool = False
    """True when the content type was not one we read."""
    redirects: list[Hop] = field(default_factory=list)
    elapsed_ms: int = 0

    def text(self) -> str:
        return self.body.decode(_charset(self.content_type), errors="replace")


DNS_TRIES = 3
DNS_RETRY_SECONDS = 0.3
DNS_TOTAL_SECONDS = 8.0
"""Shorter than the web app's limit for `/v1/url-check` (10 s)."""
# The answer "there is no such name, or it has no address". Everything else is a DNS problem.
_NO_ADDRESS = {socket.EAI_NONAME, getattr(socket, "EAI_NODATA", socket.EAI_NONAME)}


async def system_resolver(host: str, port: int) -> list[str]:
    """Every address the system resolver returns for `host`. Empty when it has none.

    Raises `FetchFailed("DNS_UNAVAILABLE")` when DNS gave no answer, also after trying again.
    """
    loop = asyncio.get_running_loop()
    reason = "timeout"
    try:
        async with asyncio.timeout(DNS_TOTAL_SECONDS):
            for attempt in range(DNS_TRIES):
                if attempt:
                    await asyncio.sleep(DNS_RETRY_SECONDS)
                try:
                    infos = await loop.getaddrinfo(host, port, type=socket.SOCK_STREAM)
                except socket.gaierror as error:
                    if error.errno in _NO_ADDRESS:
                        return []
                    reason = str(error.errno)
                else:
                    return list(dict.fromkeys(str(info[4][0]) for info in infos))
    except TimeoutError:
        reason = "timeout"
    log.warning("dns lookup failed", reason=reason)
    raise FetchFailed("DNS_UNAVAILABLE")


class SafeHttpClient:
    """Use as `async with SafeHttpClient() as client:`. One client per assessment."""

    def __init__(
        self,
        *,
        resolver: Resolver = system_resolver,
        transport: httpx2.AsyncBaseTransport | None = None,
        throttle: Throttle | None = None,
        allow_ip_literal: bool = False,
        user_agent: str = USER_AGENT_PRODUCT,
    ) -> None:
        self._resolver = resolver
        self._throttle = throttle or HostThrottle()
        self._allow_ip_literal = allow_ip_literal
        self._client = httpx2.AsyncClient(
            transport=transport,
            follow_redirects=False,
            trust_env=False,  # never use proxy settings or .netrc from the environment
            timeout=httpx2.Timeout(REQUEST_TIMEOUT_SECONDS, connect=CONNECT_TIMEOUT_SECONDS),
            headers={"User-Agent": user_agent},
        )

    async def __aenter__(self) -> "SafeHttpClient":
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self._client.aclose()

    async def get(
        self,
        url: str,
        *,
        accept: tuple[str, ...] = HTML_TYPES,
        max_bytes: int = DEFAULT_MAX_BYTES,
        timeout_seconds: float = REQUEST_TIMEOUT_SECONDS,
        follow_redirects: bool = True,
        headers: dict[str, str] | None = None,
    ) -> SafeResponse:
        """GET with every check. Raises `UrlRejected` or `FetchFailed`."""
        started = time.monotonic()
        target = normalize_url(url, allow_ip_literal=self._allow_ip_literal)
        hops: list[Hop] = []
        try:
            async with asyncio.timeout(timeout_seconds) as limit:
                while True:
                    response, address = await self._send_once(target, headers or {}, limit)
                    location = response.headers.get("location")
                    if follow_redirects and response.status_code in _REDIRECT_STATUSES and location:
                        await response.aclose()
                        hops.append(Hop(url=target.url, status=response.status_code, address=address))
                        if len(hops) > MAX_REDIRECTS:
                            raise FetchFailed("TOO_MANY_REDIRECTS")
                        target = normalize_url(
                            urljoin(target.url, location), allow_ip_literal=self._allow_ip_literal
                        )
                        continue
                    return await self._read(response, target, address, accept, max_bytes, hops, started)
        except TimeoutError as error:
            raise FetchFailed("TIMEOUT") from error

    async def _wait_for_turn(self, host: str, limit: asyncio.Timeout) -> None:
        """Waits for the host's next free slot, with the request's own time limit paused."""
        loop = asyncio.get_running_loop()
        deadline = limit.when()
        remaining = None if deadline is None else deadline - loop.time()
        limit.reschedule(None)
        try:
            await self._throttle.wait(host)
        except HostBusy as error:
            raise FetchFailed("THROTTLED") from error
        finally:
            if remaining is not None:
                limit.reschedule(loop.time() + remaining)

    async def _send_once(
        self, target: NormalizedUrl, extra_headers: dict[str, str], limit: asyncio.Timeout
    ) -> tuple[httpx2.Response, str]:
        addresses = await self._resolver(target.host, target.port)
        if not addresses:
            raise UrlRejected("DNS_NO_ADDRESS", target.host)
        for address in addresses:
            check_address(address)  # every address, not only the one we use

        await self._wait_for_turn(target.host, limit)
        candidates = _connection_order(addresses)
        for index, address in enumerate(candidates):
            is_last = index == len(candidates) - 1
            netloc = f"[{address}]" if ":" in address else address
            request = self._client.build_request(
                "GET",
                f"{target.scheme}://{netloc}{target.path_and_query}",
                headers={**extra_headers, "Host": target.host},
                extensions={"sni_hostname": target.host},
            )
            try:
                response = await self._client.send(request, stream=True)
            except httpx2.ConnectTimeout as error:
                if is_last:
                    raise FetchFailed("TIMEOUT") from error
                continue  # this address cannot be reached from here: try the next one
            except httpx2.TimeoutException as error:
                raise FetchFailed("TIMEOUT") from error
            except httpx2.ConnectError as error:
                message = str(error).lower()
                if "ssl" in message or "certificate" in message:
                    raise FetchFailed("TLS_ERROR") from error
                if is_last:
                    raise FetchFailed("UNREACHABLE") from error
                continue
            except (httpx2.RemoteProtocolError, httpx2.LocalProtocolError, httpx2.ReadError) as error:
                raise FetchFailed("PROTOCOL_ERROR") from error
            return response, address
        raise AssertionError("unreachable: candidates is never empty")

    async def _read(
        self,
        response: httpx2.Response,
        target: NormalizedUrl,
        address: str,
        accept: tuple[str, ...],
        max_bytes: int,
        hops: list[Hop],
        started: float,
    ) -> SafeResponse:
        content_type = response.headers.get("content-type", "").lower()
        media_type = content_type.split(";", 1)[0].strip()
        body = bytearray()
        truncated = False
        skipped = media_type not in accept
        try:
            if not skipped:
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > max_bytes:
                        truncated = True
                        del body[max_bytes:]
                        break
        except httpx2.TimeoutException as error:
            raise FetchFailed("TIMEOUT") from error
        except (httpx2.RemoteProtocolError, httpx2.ReadError, httpx2.DecodingError) as error:
            raise FetchFailed("PROTOCOL_ERROR") from error
        finally:
            await response.aclose()
        return SafeResponse(
            url=target.url,
            status=response.status_code,
            headers=response.headers,
            body=bytes(body),
            address=address,
            content_type=content_type,
            truncated=truncated,
            skipped_body=skipped,
            redirects=hops,
            elapsed_ms=int((time.monotonic() - started) * 1000),
        )


def _connection_order(addresses: list[str]) -> list[str]:
    """IPv4 addresses first, each family in resolver order.

    Production drops IPv6 from the scanner (decision 0016) and many networks have no working
    IPv6, so an IPv6-first site would otherwise fail where its IPv4 address answers.
    """
    return [a for a in addresses if ":" not in a] + [a for a in addresses if ":" in a]


def _charset(content_type: str) -> str:
    for part in content_type.split(";")[1:]:
        name, _, value = part.strip().partition("=")
        if name.lower() == "charset" and value:
            charset = value.strip("\"' ").lower()
            try:
                "".encode(charset)
            except LookupError:
                return "utf-8"
            return charset
    return "utf-8"
