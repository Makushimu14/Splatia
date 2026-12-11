"""Running external programs (COLMAP, the training script) and keeping their output."""

from __future__ import annotations

import subprocess
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Protocol


class CommandRunner(Protocol):
    def run(self, args: Sequence[str], log_path: Path, cwd: Path | None = None) -> int:
        """Runs a program to the end, appending its output to `log_path`; returns its exit code."""
        ...


class SubprocessRunner:
    """Runs programs for real. No console window pops up on Windows."""

    def run(self, args: Sequence[str], log_path: Path, cwd: Path | None = None) -> int:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
        with log_path.open("a", encoding="utf-8", errors="replace") as log:
            log.write(f"\n$ {subprocess.list2cmdline(list(args))}\n")
            log.flush()
            completed = subprocess.run(  # noqa: S603 - fixed programs, arguments built by us
                list(args),
                cwd=cwd,
                stdout=log,
                stderr=subprocess.STDOUT,
                creationflags=flags,
                check=False,
            )
            log.write(f"[exit code {completed.returncode}]\n")
        return completed.returncode
