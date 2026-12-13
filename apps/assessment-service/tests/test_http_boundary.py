"""Only the allowed modules may open network connections (docs/SECURITY.md section 3)."""

import ast
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"

NETWORK_MODULES = {
    "httpx",
    "httpx2",
    "httpcore",
    "httpcore2",
    "requests",
    "aiohttp",
    "urllib3",
    "socket",
    "http",
}
# Module path inside app/ → why it may use the network.
ALLOWED = {
    "security/safe_http.py": "fetches user-supplied addresses with every check",
    "delivery/callback.py": "posts results to the web app's fixed internal URL from settings",
    "storage/objects.py": "writes raw output to the S3 endpoint from settings",
}


def imported_roots(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    roots: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            roots.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            roots.add(node.module.split(".")[0])
            if node.module == "urllib" or node.module.startswith("urllib.request"):
                roots.add("urllib.request")
    return roots


def test_no_other_module_opens_its_own_connections() -> None:
    offenders = []
    for path in APP.rglob("*.py"):
        relative = path.relative_to(APP).as_posix()
        if relative in ALLOWED:
            continue
        used = imported_roots(path) & (NETWORK_MODULES | {"urllib.request"})
        if used:
            offenders.append(f"{relative}: {sorted(used)}")
    assert offenders == []
