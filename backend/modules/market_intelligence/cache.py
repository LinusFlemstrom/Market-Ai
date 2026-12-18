"""Cache marketplace pages before product matching, filtering and currency conversion."""

import hashlib
import logging
import threading
from collections.abc import Callable
from concurrent.futures import Future
from datetime import UTC, datetime, timedelta
from typing import Protocol

from pydantic import TypeAdapter
from sqlalchemy.exc import SQLAlchemyError

from modules.market_intelligence.adapters.base import ListingPage

logger = logging.getLogger("tagr.market")
_PAGE = TypeAdapter(ListingPage)


class PageStore(Protocol):
    def cached_page(self, key: str, since: datetime, now: datetime) -> dict | None: ...

    def save_page(
        self, key: str, provider: str, kind: str, fetched_at: datetime, expires_at: datetime, payload: dict
    ) -> None: ...


def _key(provider: str, scope: str, kind: str, query: str | bytes) -> str:
    # Preserve word order, punctuation and accents. Never store uploaded images or credential material.
    value = query if isinstance(query, bytes) else " ".join(query.split()).casefold().encode()
    digest = hashlib.sha256(f"v1\0{provider}\0{scope}\0{kind}\0".encode())
    digest.update(value)
    return digest.hexdigest()


class ListingCache:
    def __init__(self, store: PageStore | None):
        self._store = store
        self._fallback: dict[str, tuple[datetime, ListingPage]] = {}
        self._pending: dict[str, Future[ListingPage]] = {}
        self._lock = threading.Lock()

    def get_or_fetch(
        self,
        provider: str,
        scope: str,
        kind: str,
        query: str | bytes,
        seconds: int,
        fetch: Callable[[], ListingPage],
    ) -> ListingPage:
        if seconds <= 0:
            return fetch()

        key = _key(provider, scope, kind, query)
        now = datetime.now(UTC)
        # Coordinate identical requests only. No mutex or database connection spans the network call.
        with self._lock:
            entry = self._fallback.get(key)
            if entry and entry[0] > now:
                return entry[1]
            pending = self._pending.get(key)
            if pending is None:
                self._pending[key] = future = Future()
        if pending is not None:
            return pending.result()

        try:
            lifetime = timedelta(seconds=seconds)
            page = self._read(key, now, lifetime)
            if page is None:
                page = fetch()
                self._save(key, provider, kind, now, lifetime, page)
            future.set_result(page)
            return page
        except BaseException as exc:
            future.set_exception(exc)
            raise
        finally:
            with self._lock:
                del self._pending[key]

    def _read(self, key: str, now: datetime, lifetime: timedelta) -> ListingPage | None:
        if self._store is not None:
            try:
                payload = self._store.cached_page(key, now - lifetime, now)
                if isinstance(payload, dict) and "listings" in payload and "complete" in payload:
                    return _PAGE.validate_python(payload)
            except (SQLAlchemyError, ValueError) as exc:
                # A database failure or obsolete payload must not mark a marketplace as unavailable.
                logger.warning("Marketplace cache read failed: %s", type(exc).__name__)
        return None

    def _save(
        self, key: str, provider: str, kind: str, now: datetime, lifetime: timedelta, page: ListingPage
    ) -> None:
        expires = now + lifetime
        if self._store is not None:
            try:
                self._store.save_page(key, provider, kind, now, expires, _PAGE.dump_python(page, mode="json"))
                return
            except (SQLAlchemyError, ValueError, TypeError) as exc:
                logger.warning("Marketplace cache write failed: %s", type(exc).__name__)

        # Keep a bounded memory cache when running without a database or when it cannot be written.
        with self._lock:
            self._fallback = {k: v for k, v in self._fallback.items() if v[0] > now}
            if len(self._fallback) >= 128:
                del self._fallback[next(iter(self._fallback))]
            self._fallback[key] = (expires, page)
