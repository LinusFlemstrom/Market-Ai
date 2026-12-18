import logging
import time

import httpx

from modules.market_intelligence.adapters.base import ProviderError

logger = logging.getLogger("tagr.market")
RETRY_STATUSES = {500, 502, 503, 504}


def request_json(client: httpx.Client, label: str, method: str, url: str, **kwargs) -> dict:
    """One request with a single retry for temporary failures. Errors never include credentials."""
    for attempt in (1, 2):
        try:
            response = client.request(method, url, **kwargs)
        except httpx.HTTPError as exc:
            logger.warning("%s request failed: %s", label, type(exc).__name__)
            if attempt == 2:
                raise ProviderError(f"{label} did not answer.") from exc
        else:
            if response.status_code < 400:
                try:
                    return response.json()
                except ValueError as exc:
                    raise ProviderError(f"{label} sent an answer TAGR could not read.") from exc
            logger.warning("%s answered HTTP %s", label, response.status_code)
            if response.status_code in (401, 403):
                raise ProviderError(f"{label} rejected the API credentials.")
            if response.status_code == 429:
                raise ProviderError(f"{label}'s request limit is reached. Try again later.")
            if response.status_code not in RETRY_STATUSES or attempt == 2:
                raise ProviderError(f"{label} answered with an error.")
        time.sleep(0.4)
    raise AssertionError("unreachable")
