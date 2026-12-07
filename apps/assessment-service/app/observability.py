"""Sentry setup shared by the API and the worker.

Privacy first (docs/SECURITY.md sections 11 and 12): no user data, cookies, headers,
bodies, query strings or local variables are sent. Scanned website content must
never reach Sentry either.
"""

from typing import TYPE_CHECKING

import sentry_sdk

from app import __version__
from app.settings import Settings

if TYPE_CHECKING:
    from sentry_sdk._types import DataCollectionUserOptions

PRIVACY_OPTIONS: "DataCollectionUserOptions" = {
    "user_info": False,
    "cookies": {"mode": "off"},
    "http_headers": {"request": {"mode": "off"}},
    "http_bodies": [],
    "url_query_params": {"mode": "off"},
    "database_query_data": False,
    "queues": False,
    "stack_frame_variables": False,
}


def init_sentry(settings: Settings) -> bool:
    """Initializes Sentry when a DSN is configured. Returns True if enabled."""
    if not settings.sentry_dsn:
        return False
    sentry_sdk.init(
        dsn=str(settings.sentry_dsn),
        environment=settings.app_env,
        release=__version__,
        traces_sample_rate=0,
        data_collection=PRIVACY_OPTIONS,
    )
    return True
