from __future__ import annotations

import logging
import threading
from typing import Protocol

logger = logging.getLogger(__name__)


class JobProcessor(Protocol):
    def process_next(self) -> object | None: ...


class JobWorker:
    """Background thread processing queued jobs one at a time (one GPU, one job)."""

    def __init__(self, processor: JobProcessor, poll_interval: float = 2.0) -> None:
        self._processor = processor
        self._poll_interval = poll_interval
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def run_once(self) -> bool:
        """Processes at most one job. Returns True if a job was processed."""
        try:
            return self._processor.process_next() is not None
        except Exception:
            logger.exception("job worker iteration failed")
            return False

    def start(self) -> None:
        if self._thread is not None and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="job-worker", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 5.0) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout)
            self._thread = None

    def _loop(self) -> None:
        while not self._stop.is_set():
            # Keep draining the queue; sleep only when there is nothing to do.
            if not self.run_once():
                self._stop.wait(self._poll_interval)
