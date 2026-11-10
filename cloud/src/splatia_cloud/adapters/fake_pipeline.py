from __future__ import annotations

from pathlib import Path

from splatia_cloud.application.ports import ProgressCallback
from splatia_cloud.domain.models import Photo

_FAKE_PLY = (
    b"ply\nformat ascii 1.0\nelement vertex 0\nproperty float x\nproperty float y\n"
    b"property float z\nend_header\n"
)


class FakePipeline:
    """Produces an empty PLY file. Used in tests and until the real pipeline is wired."""

    def run(
        self,
        photos: list[Photo],
        photos_dir: Path,
        output_path: Path,
        on_progress: ProgressCallback,
    ) -> None:
        on_progress(0.5)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(_FAKE_PLY)
        on_progress(1.0)
