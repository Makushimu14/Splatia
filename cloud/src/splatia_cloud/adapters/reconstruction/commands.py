"""Running external programs (COLMAP, the training script) and keeping their output."""

from __future__ import annotations

import io
import re
import subprocess
import sys
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Protocol, cast

OutputListener = Callable[[str], None]

# Progress bars rewrite their line with "\r": treat it as a line end too.
_LINE_END = re.compile(r"\r\n|\r|\n")


class CommandRunner(Protocol):
    def run(
        self,
        args: Sequence[str],
        log_path: Path,
        cwd: Path | None = None,
        on_output: OutputListener | None = None,
    ) -> int:
        """Runs a program to the end, appending its output to `log_path`; returns its exit code.

        `on_output` receives each output line as it comes (progress reporting).
        """
        ...


class LineSplitter:
    """Cuts a stream of text chunks into lines, whatever the line ending."""

    def __init__(self, listener: OutputListener) -> None:
        self._listener = listener
        self._pending = ""

    def feed(self, chunk: str) -> None:
        parts = _LINE_END.split(self._pending + chunk)
        self._pending = parts.pop()
        for line in parts:
            if line:
                self._listener(line)

    def close(self) -> None:
        if self._pending:
            self._listener(self._pending)
            self._pending = ""


class SubprocessRunner:
    """Runs programs for real. No console window pops up on Windows."""

    def run(
        self,
        args: Sequence[str],
        log_path: Path,
        cwd: Path | None = None,
        on_output: OutputListener | None = None,
    ) -> int:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
        lines = LineSplitter(on_output or (lambda _line: None))
        with log_path.open("a", encoding="utf-8", errors="replace") as log:
            log.write(f"\n$ {subprocess.list2cmdline(list(args))}\n")
            log.flush()
            with subprocess.Popen(  # noqa: S603 - fixed programs, arguments built by us
                list(args),
                cwd=cwd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                creationflags=flags,
            ) as process:
                # read1 returns what is available now, so progress is seen as it happens.
                stdout = cast(io.BufferedReader, process.stdout)
                while chunk := stdout.read1(4096):
                    text = chunk.decode("utf-8", errors="replace")
                    log.write(text)
                    log.flush()
                    lines.feed(text)
                lines.close()
                code = process.wait()
            log.write(f"\n[exit code {code}]\n")
        return code
