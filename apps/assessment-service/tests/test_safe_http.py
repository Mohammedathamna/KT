"""The safe HTTP client (docs/SECURITY.md sections 3.2-3.4 and 3.6).

The network is replaced by httpx2.MockTransport and the resolver by a dictionary, so these
tests show exactly which address the client connects to and when it refuses.
"""

import asyncio
from collections.abc import Callable

import httpx2
import pytest

from app.security.safe_http import FetchFailed, SafeHttpClient
from app.security.throttle import HostThrottle
from app.security.url_guard import UrlRejected

PUBLIC = "93.184.215.14"
PUBLIC_2 = "93.184.215.15"


def resolver_for(table: dict[str, list[str]]) -> Callable[[str, int], object]:
    calls: list[str] = []

    async def resolve(host: str, port: int) -> list[str]:
        calls.append(host)
        return table.get(host, [])

    resolve.calls = calls  # type: ignore[attr-defined]
    return resolve


def client(
    table: dict[str, list[str]],
    handler: Callable[[httpx2.Request], httpx2.Response],
    *,
    resolver: object | None = None,
) -> SafeHttpClient:
    return SafeHttpClient(
        resolver=resolver or resolver_for(table),  # type: ignore[arg-type]
        transport=httpx2.MockTransport(handler),
        throttle=HostThrottle(per_second=1000),
    )


def html(body: str = "<html><title>ok</title></html>", status: int = 200, **headers: str) -> httpx2.Response:
    return httpx2.Response(status, headers={"content-type": "text/html; charset=utf-8", **headers}, text=body)


async def test_connects_to_the_checked_address_with_the_original_host() -> None:
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return html()

    async with client({"example.com": [PUBLIC]}, handler) as http:
        response = await http.get("https://example.com/page?x=1")

    assert response.status == 200
    assert response.address == PUBLIC
    assert response.text() == "<html><title>ok</title></html>"
    request = seen[0]
    assert request.url.host == PUBLIC
    assert request.url.raw_path == b"/page?x=1"
    assert request.headers["host"] == "example.com"
    assert request.extensions["sni_hostname"] == "example.com"
    assert request.headers["user-agent"].startswith("KeepTrackAssessment/")


async def test_blocks_names_that_resolve_to_private_addresses() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise AssertionError("must not connect")

    for addresses in (["10.0.0.5"], ["127.0.0.1"], ["169.254.169.254"], ["::1"], ["::ffff:192.168.0.1"]):
        async with client({"evil.example.org": addresses}, handler) as http:
            with pytest.raises(UrlRejected) as caught:
                await http.get("https://evil.example.org/")
        assert caught.value.code == "ADDRESS_BLOCKED"


async def test_checks_every_resolved_address_not_only_the_first() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise AssertionError("must not connect")

    async with client({"mixed.example.org": [PUBLIC, "10.0.0.1"]}, handler) as http:
        with pytest.raises(UrlRejected):
            await http.get("https://mixed.example.org/")


async def test_unknown_names_are_refused() -> None:
    async with client({}, lambda request: html()) as http:
        with pytest.raises(UrlRejected) as caught:
            await http.get("https://nothing.example.org/")
    assert caught.value.code == "DNS_NO_ADDRESS"


async def test_dns_rebinding_cannot_switch_the_address_after_the_check() -> None:
    """The second lookup returns an internal address: the client re-checks every hop."""
    answers = iter([[PUBLIC], ["127.0.0.1"]])
    seen_hosts: list[str] = []

    async def rebinding(host: str, port: int) -> list[str]:
        return next(answers)

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen_hosts.append(request.url.host)
        return html(status=302, location="https://rebind.example.org/again")

    async with client({}, handler, resolver=rebinding) as http:
        with pytest.raises(UrlRejected) as caught:
            await http.get("https://rebind.example.org/")
    assert caught.value.code == "ADDRESS_BLOCKED"
    assert seen_hosts == [PUBLIC]  # only ever connected to the checked public address


async def test_follows_redirects_and_records_them() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.headers["host"] == "example.com":
            return html(status=301, location="https://www.example.com/home")
        return html("<p>home</p>")

    table = {"example.com": [PUBLIC], "www.example.com": [PUBLIC_2]}
    async with client(table, handler) as http:
        response = await http.get("http://example.com/")
    assert response.url == "https://www.example.com/home"
    assert response.address == PUBLIC_2
    assert [(hop.url, hop.status) for hop in response.redirects] == [("http://example.com/", 301)]


@pytest.mark.parametrize(
    ("location", "code"),
    [
        ("http://127.0.0.1/admin", "URL_IP_LITERAL"),
        ("http://169.254.169.254/latest/meta-data/", "URL_IP_LITERAL"),
        ("http://localhost:8000/", "URL_PORT"),
        ("http://localhost/", "URL_HOST_BLOCKED"),
        ("https://internal.example.org/", "ADDRESS_BLOCKED"),
        ("file:///etc/passwd", "URL_SCHEME"),
        ("https://example.com:6379/", "URL_PORT"),
    ],
)
async def test_redirects_to_internal_targets_are_blocked(location: str, code: str) -> None:
    connected: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        connected.append(request.headers["host"])
        return html(status=302, location=location)

    table = {"example.com": [PUBLIC], "internal.example.org": ["10.1.1.1"]}
    async with client(table, handler) as http:
        with pytest.raises(UrlRejected) as caught:
            await http.get("https://example.com/")
    assert caught.value.code == code
    assert connected == ["example.com"]


async def test_stops_after_five_redirects() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        return html(status=302, location=f"/r{len(request.url.path)}")

    async with client({"example.com": [PUBLIC]}, handler) as http:
        with pytest.raises(FetchFailed) as caught:
            await http.get("https://example.com/")
    assert caught.value.code == "TOO_MANY_REDIRECTS"


async def test_stops_reading_oversized_responses() -> None:
    big = b"<html>" + b"a" * 100_000

    def handler(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(200, headers={"content-type": "text/html"}, content=big)

    async with client({"example.com": [PUBLIC]}, handler) as http:
        response = await http.get("https://example.com/", max_bytes=1000)
    assert response.truncated
    assert len(response.body) == 1000


async def test_does_not_read_unexpected_content_types() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(
            200, headers={"content-type": "application/octet-stream"}, content=b"\x00" * 10
        )

    async with client({"example.com": [PUBLIC]}, handler) as http:
        response = await http.get("https://example.com/file")
    assert response.skipped_body
    assert response.body == b""


async def test_slow_responses_time_out() -> None:
    async def slow(request: httpx2.Request) -> httpx2.Response:
        await asyncio.sleep(5)
        return html()

    http = SafeHttpClient(
        resolver=resolver_for({"example.com": [PUBLIC]}),  # type: ignore[arg-type]
        transport=httpx2.MockTransport(slow),
        throttle=HostThrottle(per_second=1000),
    )
    async with http:
        with pytest.raises(FetchFailed) as caught:
            await http.get("https://example.com/", timeout_seconds=0.1)
    assert caught.value.code == "TIMEOUT"


async def test_connection_errors_are_reported_without_details_of_the_network() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("connection refused")

    async with client({"example.com": [PUBLIC]}, handler) as http:
        with pytest.raises(FetchFailed) as caught:
            await http.get("https://example.com/")
    assert caught.value.code == "UNREACHABLE"


PUBLIC_V6 = "2606:2800:21f:cb07:6820:80da:af6b:8b2c"


async def test_tries_ipv4_before_ipv6() -> None:
    seen: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request.url.host)
        return html()

    async with client({"example.com": [PUBLIC_V6, PUBLIC]}, handler) as http:
        response = await http.get("https://example.com/")
    assert seen == [PUBLIC]
    assert response.address == PUBLIC


@pytest.mark.parametrize(
    "failure",
    [httpx2.ConnectTimeout("timed out"), httpx2.ConnectError("network is unreachable")],
)
async def test_falls_back_to_the_next_address_when_one_cannot_be_reached(failure: Exception) -> None:
    seen: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request.url.host)
        if request.url.host == PUBLIC:
            raise failure
        return html()

    async with client({"example.com": [PUBLIC, PUBLIC_V6]}, handler) as http:
        response = await http.get("https://example.com/")
    assert seen == [PUBLIC, PUBLIC_V6]
    assert response.address == PUBLIC_V6
    assert response.status == 200


async def test_reports_the_last_failure_when_no_address_answers() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.url.host == PUBLIC:
            raise httpx2.ConnectError("connection refused")
        raise httpx2.ConnectTimeout("timed out")

    async with client({"example.com": [PUBLIC_V6, PUBLIC]}, handler) as http:
        with pytest.raises(FetchFailed) as caught:
            await http.get("https://example.com/")
    assert caught.value.code == "TIMEOUT"


async def test_tls_errors_do_not_try_another_address() -> None:
    seen: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request.url.host)
        raise httpx2.ConnectError("[SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed")

    async with client({"example.com": [PUBLIC, PUBLIC_2]}, handler) as http:
        with pytest.raises(FetchFailed) as caught:
            await http.get("https://example.com/")
    assert caught.value.code == "TLS_ERROR"
    assert seen == [PUBLIC]


async def test_requests_to_one_host_are_spaced_out() -> None:
    throttle = HostThrottle(per_second=20)
    loop = asyncio.get_running_loop()
    started = loop.time()
    for _ in range(3):
        await throttle.wait("example.com")
    await throttle.wait("other.example.org")  # another host is not delayed further
    assert loop.time() - started >= 0.09


def test_user_agent_names_keep_track_and_links_to_the_scanner_page() -> None:
    from app.security.safe_http import user_agent

    value = user_agent("https://example.test/en/scanner")
    assert value.startswith("KeepTrackAssessment/")
    assert value.endswith("(+https://example.test/en/scanner)")
