"""Exchange rates from the European Central Bank, through frankfurter.dev (no key needed)."""

import logging
import threading
import time

import httpx

logger = logging.getLogger("tagr.market")
RATES_URL = "https://api.frankfurter.dev/v1/latest"
MAX_AGE_SECONDS = 12 * 3600


class CurrencyConverter:
    def __init__(self, timeout: float = 8, transport: httpx.BaseTransport | None = None):
        self._client = httpx.Client(timeout=timeout, transport=transport)
        self._rates: dict[str, float] = {}
        self._loaded_at = 0.0
        self._lock = threading.Lock()

    def rate(self, source: str, target: str) -> float | None:
        """Returns None when no reliable rate is available. Callers must then leave the price out."""
        if source == target:
            return 1.0
        rates = self._load()
        if source not in rates or target not in rates:
            return None
        return rates[target] / rates[source]

    def _load(self) -> dict[str, float]:
        with self._lock:
            if self._rates and time.monotonic() - self._loaded_at < MAX_AGE_SECONDS:
                return self._rates
            try:
                response = self._client.get(RATES_URL, params={"base": "EUR"})
                response.raise_for_status()
                self._rates = {"EUR": 1.0, **response.json()["rates"]}
                self._loaded_at = time.monotonic()
            except (httpx.HTTPError, ValueError, KeyError) as exc:
                logger.warning("Exchange rates unavailable: %s", type(exc).__name__)
                return {}
            return self._rates
