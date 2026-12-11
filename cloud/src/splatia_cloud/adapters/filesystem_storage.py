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
        # Two phones (or two picks) can both name a photo "IMG_0001.jpg".
        target = self.photos_dir(project_id) / filename
        counter = 1
        while True:
            try:
                with target.open("xb") as file:
                    file.write(content)
                return target
            except FileExistsError:
                counter += 1
                name = Path(filename)
                target = target.with_name(f"{name.stem}-{counter}{name.suffix}")

    def photo_path(self, project_id: str, filename: str) -> Path:
        return self.photos_dir(project_id) / filename

    def model_path(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "model.ply"

    def thumbnail_path(self, project_id: str, photo_filename: str) -> Path:
        # Keep the photo's extension in the name: "a.jpg" and "a.png" get their own thumbnail.
        return self._project_dir(project_id) / "thumbnails" / f"{photo_filename}.jpg"

    def delete_photo(self, project_id: str, photo_filename: str) -> None:
        self.photo_path(project_id, photo_filename).unlink(missing_ok=True)
        self.thumbnail_path(project_id, photo_filename).unlink(missing_ok=True)

    def delete_project(self, project_id: str) -> None:
        shutil.rmtree(self._project_dir(project_id), ignore_errors=True)
