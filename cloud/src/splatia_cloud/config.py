from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

DEMO_PIPELINE = "demo"
GAUSSIAN_SPLATTING_PIPELINE = "gaussian-splatting"
PIPELINES = (DEMO_PIPELINE, GAUSSIAN_SPLATTING_PIPELINE)


@dataclass(frozen=True)
class GaussianSplattingSettings:
    """Where the tools of the real reconstruction are installed."""

    colmap: Path  # COLMAP.bat (Windows) or colmap
    repository: Path  # clone of graphdeco-inria/gaussian-splatting
    python: Path  # python of the environment where that code is installed
    iterations: int = 30_000

    def problems(self) -> list[str]:
        """What is wrong with these paths, in words; empty when everything is in place."""
        found = []
        if not self.colmap.is_file():
            found.append(f"SPLATIA_COLMAP: no file at {self.colmap}")
        if not (self.repository / "train.py").is_file():
            found.append(f"SPLATIA_GS_REPO: no train.py in {self.repository}")
        if not self.python.is_file():
            found.append(f"SPLATIA_GS_PYTHON: no file at {self.python}")
        if self.iterations < 1:
            found.append("SPLATIA_GS_ITERATIONS must be a positive number")
        return found


@dataclass(frozen=True)
class Settings:
    """Server settings. The API token is mandatory: there is no insecure default."""

    api_token: str
    data_dir: Path
    pipeline: str = DEMO_PIPELINE
    gaussian_splatting: GaussianSplattingSettings | None = None

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> Settings:
        env = os.environ if env is None else env
        token = env.get("SPLATIA_API_TOKEN", "").strip()
        if not token:
            raise RuntimeError("SPLATIA_API_TOKEN must be set")
        # Absolute: the external tools run from their own folder, not from the server's.
        data_dir = Path(env.get("SPLATIA_DATA_DIR", "data")).resolve()
        pipeline = env.get("SPLATIA_PIPELINE", DEMO_PIPELINE).strip() or DEMO_PIPELINE
        if pipeline not in PIPELINES:
            raise RuntimeError(f"SPLATIA_PIPELINE must be one of: {', '.join(PIPELINES)}")
        if pipeline == DEMO_PIPELINE:
            return cls(api_token=token, data_dir=data_dir)

        missing = [
            name
            for name in ("SPLATIA_COLMAP", "SPLATIA_GS_REPO", "SPLATIA_GS_PYTHON")
            if not env.get(name, "").strip()
        ]
        if missing:
            raise RuntimeError(f"SPLATIA_PIPELINE={pipeline} also needs: {', '.join(missing)}")
        try:
            iterations = int(env.get("SPLATIA_GS_ITERATIONS", "30000"))
        except ValueError:
            raise RuntimeError("SPLATIA_GS_ITERATIONS must be a whole number") from None
        tools = GaussianSplattingSettings(
            colmap=Path(env["SPLATIA_COLMAP"].strip()),
            repository=Path(env["SPLATIA_GS_REPO"].strip()),
            python=Path(env["SPLATIA_GS_PYTHON"].strip()),
            iterations=iterations,
        )
        problems = tools.problems()
        if problems:
            raise RuntimeError("Cannot use the real pipeline:\n  " + "\n  ".join(problems))
        return cls(api_token=token, data_dir=data_dir, pipeline=pipeline, gaussian_splatting=tools)
