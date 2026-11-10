from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    """Server settings. The API token is mandatory: there is no insecure default."""

    api_token: str
    data_dir: Path

    @classmethod
    def from_env(cls) -> Settings:
        token = os.environ.get("SPLATIA_API_TOKEN", "").strip()
        if not token:
            raise RuntimeError("SPLATIA_API_TOKEN must be set")
        data_dir = Path(os.environ.get("SPLATIA_DATA_DIR", "data"))
        return cls(api_token=token, data_dir=data_dir)
