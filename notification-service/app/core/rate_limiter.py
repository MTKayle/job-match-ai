"""Async token-bucket rate limiter for protecting email provider quotas."""

from __future__ import annotations

import asyncio
import time


class AsyncTokenBucket:
    """Thread/task-safe async token bucket limiting sustained requests/sec."""

    def __init__(self, rate_per_second: float, capacity: float | None = None) -> None:
        self.rate = max(0.5, float(rate_per_second))
        self.capacity = max(1.0, float(capacity if capacity is not None else max(2.0, self.rate)))
        self._tokens = self.capacity
        self._last_refill = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        while True:
            async with self._lock:
                now = time.monotonic()
                elapsed = max(0.0, now - self._last_refill)
                self._tokens = min(self.capacity, self._tokens + elapsed * self.rate)
                self._last_refill = now
                if self._tokens >= 1.0:
                    self._tokens -= 1.0
                    return
                wait_for = (1.0 - self._tokens) / self.rate
            await asyncio.sleep(wait_for)
