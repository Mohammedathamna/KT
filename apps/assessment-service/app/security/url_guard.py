"""URL and address checks for every outgoing request (docs/SECURITY.md sections 3.1 and 3.2).

Two separate steps:
- `normalize_url` checks the URL itself (scheme, port, credentials, hostname).
- `check_address` checks one resolved IP address. `safe_http` calls it for **every**
  address DNS returns, then connects to the checked address (no DNS rebinding).

Both raise `UrlRejected` with a stable code that the web app can show and count.
"""

import ipaddress
import re
from dataclasses import dataclass
from typing import Literal
from urllib.parse import SplitResult, urlsplit, urlunsplit

MAX_URL_LENGTH = 2048
ALLOWED_PORTS = {"http": 80, "https": 443}

RejectionCode = Literal[
    "URL_INVALID",
    "URL_TOO_LONG",
    "URL_SCHEME",
    "URL_PORT",
    "URL_CREDENTIALS",
    "URL_IP_LITERAL",
    "URL_HOST_BLOCKED",
    "ADDRESS_BLOCKED",
    "DNS_NO_ADDRESS",
]


class UrlRejected(Exception):  # noqa: N818  # reads as a result: "URL rejected"
    """The URL or one of its addresses may not be fetched."""

    def __init__(self, code: RejectionCode, detail: str = "") -> None:
        super().__init__(f"{code}: {detail}" if detail else code)
        self.code: RejectionCode = code


@dataclass(frozen=True)
class NormalizedUrl:
    """A URL that passed `normalize_url`. `host` is lowercase IDNA (punycode)."""

    url: str
    scheme: Literal["http", "https"]
    host: str
    port: int
    path_and_query: str

    @property
    def origin(self) -> str:
        return f"{self.scheme}://{self.host}"


# Names that never point to a public website (RFC 6761, RFC 8375, common internal suffixes).
_BLOCKED_NAMES = {"localhost", "localhost.localdomain", "metadata", "metadata.google.internal"}
_BLOCKED_SUFFIXES = (
    ".localhost",
    ".local",
    ".internal",
    ".intranet",
    ".lan",
    ".home",
    ".corp",
    ".home.arpa",
    ".arpa",
    ".test",
    ".example",
    ".invalid",
    ".onion",
)
# Anything made only of digits, dots and hex markers is an IP address in some notation
# (decimal "2130706433", octal "0177.0.0.1", hex "0x7f.1", short "127.1"), even when the
# standard parser does not accept it. Such hosts are refused, never resolved.
_NUMERIC_HOST = re.compile(r"^(0x[0-9a-f]+|[0-9]+)(\.(0x[0-9a-f]+|[0-9]+))*\.?$", re.IGNORECASE)
_HOST_LABEL = re.compile(r"^(?!-)[a-z0-9-]{1,63}(?<!-)$")


def normalize_url(raw: str, *, allow_ip_literal: bool = False) -> NormalizedUrl:
    """Checks and normalizes a website address typed by a person or found in a redirect.

    A missing scheme means https. The fragment is dropped; the path defaults to "/".
    """
    text = raw.strip()
    if not text:
        raise UrlRejected("URL_INVALID", "empty")
    if len(text) > MAX_URL_LENGTH:
        raise UrlRejected("URL_TOO_LONG")
    if any(ord(char) < 0x21 for char in text):
        raise UrlRejected("URL_INVALID", "control or space characters")
    if "://" not in text:
        if re.match(r"^[a-z][a-z0-9+.-]*:", text, re.IGNORECASE) and not re.match(r"^[^:/]+:\d+", text):
            raise UrlRejected("URL_SCHEME")
        text = f"https://{text}"

    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError as error:
        raise UrlRejected("URL_INVALID", "unparseable") from error

    scheme = parts.scheme.lower()
    if scheme not in ALLOWED_PORTS:
        raise UrlRejected("URL_SCHEME")
    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise UrlRejected("URL_CREDENTIALS")
    if port is not None and port != ALLOWED_PORTS[scheme]:
        raise UrlRejected("URL_PORT")

    host = _normalize_host(parts, allow_ip_literal=allow_ip_literal)
    path = parts.path or "/"
    query = f"?{parts.query}" if parts.query else ""
    netloc = f"[{host}]" if ":" in host else host
    url = urlunsplit((scheme, netloc, path, parts.query, ""))
    if len(url) > MAX_URL_LENGTH:
        raise UrlRejected("URL_TOO_LONG")
    return NormalizedUrl(
        url=url,
        scheme=scheme,  # type: ignore[arg-type]  # checked against ALLOWED_PORTS above
        host=host,
        port=ALLOWED_PORTS[scheme],
        path_and_query=f"{path}{query}",
    )


def _normalize_host(parts: SplitResult, *, allow_ip_literal: bool) -> str:
    hostname = parts.hostname
    if not hostname:
        raise UrlRejected("URL_INVALID", "no host")
    hostname = hostname.rstrip(".")

    literal = _parse_ip_literal(hostname)
    if literal is not None or _NUMERIC_HOST.match(hostname):
        if not allow_ip_literal or literal is None:
            raise UrlRejected("URL_IP_LITERAL")
        check_address(str(literal))
        return str(literal)

    try:
        host = hostname.encode("idna").decode("ascii").lower()
    except UnicodeError as error:
        raise UrlRejected("URL_INVALID", "hostname is not valid IDNA") from error

    if host in _BLOCKED_NAMES or host.endswith(_BLOCKED_SUFFIXES):
        raise UrlRejected("URL_HOST_BLOCKED")
    labels = host.split(".")
    if len(host) > 253 or len(labels) < 2 or not all(_HOST_LABEL.match(label) for label in labels):
        raise UrlRejected("URL_INVALID", "hostname")
    if labels[-1].isdigit():
        raise UrlRejected("URL_IP_LITERAL")
    return host


def _parse_ip_literal(hostname: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    try:
        return ipaddress.ip_address(hostname.split("%", 1)[0])
    except ValueError:
        return None


def check_address(address: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address:
    """Refuses any address that is not a normal public unicast address (SECURITY.md 3.2)."""
    try:
        ip = ipaddress.ip_address(address.split("%", 1)[0])
    except ValueError as error:
        raise UrlRejected("ADDRESS_BLOCKED", "not an IP address") from error
    for candidate in _with_embedded_ipv4(ip):
        if not _is_public_unicast(candidate):
            raise UrlRejected("ADDRESS_BLOCKED", str(ip))
    return ip


def _with_embedded_ipv4(
    ip: ipaddress.IPv4Address | ipaddress.IPv6Address,
) -> list[ipaddress.IPv4Address | ipaddress.IPv6Address]:
    """The address itself and every IPv4 address hidden inside an IPv6 form."""
    found: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = [ip]
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            found.append(ip.ipv4_mapped)
        if ip.sixtofour is not None:
            found.append(ip.sixtofour)
        if ip.teredo is not None:
            found.extend(ip.teredo)
        if ip in _NAT64:
            found.append(ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF))
        if int(ip) >> 32 == 0 and int(ip) > 1:
            # IPv4-compatible form ::a.b.c.d (deprecated, still parsed by some stacks).
            found.append(ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF))
    return found


_NAT64 = ipaddress.IPv6Network("64:ff9b::/96")
_EXTRA_BLOCKED = (
    ipaddress.IPv4Network("100.64.0.0/10"),  # carrier-grade NAT
    ipaddress.IPv4Network("192.0.0.0/24"),  # IETF protocol assignments
    ipaddress.IPv4Network("198.18.0.0/15"),  # benchmarking
    ipaddress.IPv6Network("64:ff9b:1::/48"),  # local-use NAT64
    ipaddress.IPv6Network("2001:db8::/32"),  # documentation
    ipaddress.IPv6Network("fec0::/10"),  # deprecated site-local
)


def _is_public_unicast(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or not ip.is_global
    ):
        return False
    if isinstance(ip, ipaddress.IPv4Address) and ip.packed[0] == 0:
        return False
    return not any(ip.version == network.version and ip in network for network in _EXTRA_BLOCKED)
