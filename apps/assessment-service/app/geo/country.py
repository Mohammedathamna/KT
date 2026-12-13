"""Hosting country of an assessed website (decision 0012, item 9).

Reads the DB-IP Lite country database (MMDB format, CC BY 4.0, "IP Geolocation by DB-IP",
https://db-ip.com). The file is not in Git; its path comes from `dbip_country_path`.
Without the file the country is simply unknown.
"""

from functools import lru_cache
from pathlib import Path
from typing import Any

import maxminddb
import structlog

log = structlog.get_logger()


@lru_cache(maxsize=1)
def _reader(path: str) -> Any:
    try:
        return maxminddb.open_database(path)
    except (OSError, ValueError, maxminddb.InvalidDatabaseError):
        log.warning("country database could not be opened")
        return None


def country_for(address: str | None, database: Path | None) -> str | None:
    """ISO 3166-1 alpha-2 code of the address's country, or None."""
    if not address or database is None:
        return None
    reader = _reader(str(database))
    if reader is None:
        return None
    try:
        record = reader.get(address)
    except ValueError:
        return None
    if not isinstance(record, dict):
        return None
    code = (record.get("country") or {}).get("iso_code")
    return code.upper() if isinstance(code, str) and len(code) == 2 else None
