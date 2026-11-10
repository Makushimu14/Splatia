from __future__ import annotations

import shutil
from pathlib import Path


class LocalFileStorage:
    """Stores photos and models under <root>/<project_id>/."""

    def __init__(self, root: Path | str) -> None:
        self._root = Path(root)
        self._root.mkdir(parents=True, exist_ok=True)

    def _project_dir(self, project_id: str) -> Path:
        return self._root / project_id

    def photos_dir(self, project_id: str) -> Path:
        path = self._project_dir(project_id) / "photos"
        path.mkdir(parents=True, exist_ok=True)
        return path

    def save_photo(self, project_id: str, filename: str, content: bytes) -> Path:
        target = self.photos_dir(project_id) / filename
        target.write_bytes(content)
        return target

    def model_path(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "model.ply"

    def delete_project(self, project_id: str) -> None:
        shutil.rmtree(self._project_dir(project_id), ignore_errors=True)
