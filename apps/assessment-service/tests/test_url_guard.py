"""URL and address checks (docs/SECURITY.md sections 3.1, 3.2 and 3.6)."""

import pytest

from app.security.url_guard import UrlRejected, check_address, normalize_url


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("example.com", "https://example.com/"),
        ("  HTTPS://Example.COM  ", "https://example.com/"),
        ("http://example.com:80/a?b=1#frag", "http://example.com/a?b=1"),
        ("https://example.com:443/path", "https://example.com/path"),
        ("https://www.example.com./", "https://www.example.com/"),
        ("https://مثال.السعودية/", "https://xn--mgbh0fb.xn--mgberp4a5d4ar/"),
        ("bücher.de", "https://xn--bcher-kva.de/"),
    ],
)
def test_normalizes_public_addresses(raw: str, expected: str) -> None:
    assert normalize_url(raw).url == expected


@pytest.mark.parametrize(
    ("raw", "code"),
    [
        ("", "URL_INVALID"),
        ("ftp://example.com/", "URL_SCHEME"),
        ("file:///etc/passwd", "URL_SCHEME"),
        ("javascript:alert(1)", "URL_SCHEME"),
        ("gopher://example.com/", "URL_SCHEME"),
        ("https://example.com:8080/", "URL_PORT"),
        ("example.com:22", "URL_PORT"),
        ("http://example.com:443/", "URL_PORT"),
        ("https://user:pass@example.com/", "URL_CREDENTIALS"),
        ("https://user@example.com/", "URL_CREDENTIALS"),
        ("https://example.com@169.254.169.254/", "URL_CREDENTIALS"),
        ("https://exa mple.com/", "URL_INVALID"),
        ("https://intranet/", "URL_INVALID"),
        ("https://-bad-.com/", "URL_INVALID"),
        ("https://" + "a" * 2050 + ".com/", "URL_TOO_LONG"),
        ("localhost", "URL_HOST_BLOCKED"),
        ("https://LOCALHOST./", "URL_HOST_BLOCKED"),
        ("https://app.localhost/", "URL_HOST_BLOCKED"),
        ("https://printer.local/", "URL_HOST_BLOCKED"),
        ("https://db.internal/", "URL_HOST_BLOCKED"),
        ("https://metadata.google.internal/", "URL_HOST_BLOCKED"),
        ("https://router.home.arpa/", "URL_HOST_BLOCKED"),
        ("https://1.0.0.127.in-addr.arpa/", "URL_HOST_BLOCKED"),
    ],
)
def test_rejects_invalid_and_internal_urls(raw: str, code: str) -> None:
    with pytest.raises(UrlRejected) as caught:
        normalize_url(raw)
    assert caught.value.code == code


@pytest.mark.parametrize(
    "raw",
    [
        "http://127.0.0.1/",
        "http://8.8.8.8/",
        "http://[::1]/",
        "http://[::ffff:127.0.0.1]/",
        "http://2130706433/",  # decimal 127.0.0.1
        "http://0177.0.0.1/",  # octal
        "http://0x7f.0.0.1/",  # hex
        "http://0x7f000001/",
        "http://127.1/",  # short form
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1./",
    ],
)
def test_public_form_refuses_any_ip_address(raw: str) -> None:
    with pytest.raises(UrlRejected) as caught:
        normalize_url(raw)
    assert caught.value.code == "URL_IP_LITERAL"


def test_ip_literals_when_allowed_are_still_checked() -> None:
    assert normalize_url("http://8.8.8.8/", allow_ip_literal=True).host == "8.8.8.8"
    with pytest.raises(UrlRejected) as caught:
        normalize_url("http://127.0.0.1/", allow_ip_literal=True)
    assert caught.value.code == "ADDRESS_BLOCKED"
    with pytest.raises(UrlRejected):
        normalize_url("http://0x7f.1/", allow_ip_literal=True)  # odd notations never allowed


@pytest.mark.parametrize(
    "address",
    [
        "10.1.2.3",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.1.1",
        "127.0.0.1",
        "127.255.255.254",
        "0.0.0.0",  # noqa: S104  # an address to refuse, not a bind
        "0.1.2.3",
        "169.254.169.254",  # cloud metadata
        "100.64.0.1",  # carrier-grade NAT
        "192.0.0.170",
        "198.18.0.1",
        "224.0.0.1",  # multicast
        "239.255.255.250",
        "240.0.0.1",  # reserved
        "255.255.255.255",
        "192.0.2.1",  # documentation
        "::1",
        "::",
        "fe80::1",
        "fe80::1%eth0",
        "fc00::1",
        "fd12:3456::1",
        "ff02::1",
        "2001:db8::1",
        "fec0::1",
        "::ffff:127.0.0.1",  # IPv4-mapped
        "::ffff:10.0.0.1",
        "::ffff:169.254.169.254",
        "::127.0.0.1",  # IPv4-compatible
        "2002:7f00:1::",  # 6to4 around 127.0.0.1
        "2002:a00:1::",  # 6to4 around 10.0.0.1
        "64:ff9b::a00:1",  # NAT64 around 10.0.0.1
        "64:ff9b::7f00:1",
        "64:ff9b:1::1",
        "2001:0:4136:e378:8000:63bf:f5ff:fffe",  # Teredo with a private client address
        "not-an-ip",
    ],
)
def test_blocks_non_public_addresses(address: str) -> None:
    with pytest.raises(UrlRejected) as caught:
        check_address(address)
    assert caught.value.code == "ADDRESS_BLOCKED"


@pytest.mark.parametrize(
    "address", ["8.8.8.8", "1.1.1.1", "93.184.215.14", "2606:4700:4700::1111", "2a00:1450:4001:80b::200e"]
)
def test_allows_public_addresses(address: str) -> None:
    assert str(check_address(address)) == address
