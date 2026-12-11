"""Step 1 of a real reconstruction: COLMAP finds where each photo was taken from."""

from __future__ import annotations

import shutil
import struct
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from splatia_cloud.adapters.reconstruction.commands import CommandRunner
from splatia_cloud.adapters.reconstruction.image_size import (
    read_exif_orientation,
    read_image_size,
)
from splatia_cloud.adapters.reconstruction.upright import (
    TARGET_UP,
    read_camera_rotations,
    rotation_between,
    scene_up,
    similarity_file_text,
)
from splatia_cloud.domain.models import Photo

MIN_PLACED_PHOTOS = 3

# Share of the COLMAP step reached after each command (the mapper is by far the longest).
_PROGRESS = {"extract": 0.15, "match": 0.35, "map": 0.85, "undistort": 1.0}


class ReconstructionError(Exception):
    """A failure explained in words the user can act on (shown on the phone)."""


@dataclass(frozen=True)
class ColmapPreparer:
    """Turns photos into a dataset the Inria training script reads: images/ and sparse/0.

    Photos of the same size are taken as coming from the same camera, which helps COLMAP;
    a phone gives a portrait and a landscape size, hence one folder per size.
    """

    colmap: Path
    runner: CommandRunner
    # Undistorted images are capped at this width/height: enough detail, and the training
    # stays within the 8 GB of a laptop GPU.
    max_image_size: int = 1600

    def prepare(
        self,
        photos: list[Photo],
        photos_dir: Path,
        workspace: Path,
        on_progress: Callable[[float], None],
    ) -> Path:
        if workspace.exists():
            shutil.rmtree(workspace)
        images = workspace / "input"
        self._copy_grouped_by_size(photos, photos_dir, images)
        database = workspace / "database.db"
        distorted = workspace / "distorted"
        dataset = workspace / "dataset"
        log = workspace / "colmap.log"

        self._step(
            "extract",
            log,
            on_progress,
            "feature_extractor",
            "--database_path", database,
            "--image_path", images,
            "--ImageReader.camera_model", "OPENCV",
            "--ImageReader.single_camera_per_folder", "1",
        )  # fmt: skip
        self._step("match", log, on_progress, "exhaustive_matcher", "--database_path", database)
        (distorted / "sparse").mkdir(parents=True)
        mapped = self._step(
            "map",
            log,
            on_progress,
            "mapper",
            "--database_path", database,
            "--image_path", images,
            "--output_path", distorted / "sparse",
            # Same tighter tolerance as the Inria conversion script.
            "--Mapper.ba_global_function_tolerance", "0.000001",
            # COLMAP 4 ends in error when it cannot place any photo: that case is explained
            # below in words the user can act on.
            allow_failure=True,
        )  # fmt: skip
        model, placed = self._largest_model(distorted / "sparse")
        if not mapped and placed == 0 and not _no_starting_pair(log):
            raise ReconstructionError(f"COLMAP mapper failed; details in {log}")
        if placed < MIN_PLACED_PHOTOS:
            raise ReconstructionError(
                f"COLMAP could only place {placed} of {len(photos)} photos: take more photos "
                "with plenty of overlap (each part of the scene seen from several angles)."
            )
        model = self._stand_upright(model, images, distorted / "upright", log)
        self._step(
            "undistort",
            log,
            on_progress,
            "image_undistorter",
            "--image_path", images,
            "--input_path", model,
            "--output_path", dataset,
            "--output_type", "COLMAP",
            "--max_image_size", str(self.max_image_size),
        )  # fmt: skip
        # The training script expects the model in sparse/0.
        sparse = dataset / "sparse"
        target = sparse / "0"
        target.mkdir(parents=True, exist_ok=True)
        for item in list(sparse.iterdir()):
            if item != target:
                shutil.move(str(item), target / item.name)
        return dataset

    @staticmethod
    def _copy_grouped_by_size(photos: list[Photo], photos_dir: Path, images: Path) -> None:
        for photo in photos:
            source = photos_dir / photo.filename
            size = read_image_size(source)
            folder = images / (f"{size[0]}x{size[1]}" if size else "other")
            folder.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, folder / photo.filename)

    def _step(
        self,
        name: str | None,
        log: Path,
        on_progress: Callable[[float], None],
        command: str,
        *args: str | Path,
        allow_failure: bool = False,
    ) -> bool:
        """Runs one COLMAP command; False when it failed and `allow_failure` is set."""
        code = self.runner.run([str(self.colmap), command, *map(str, args)], log)
        if code != 0:
            if allow_failure:
                return False
            raise ReconstructionError(
                f"COLMAP {command} failed (exit code {code}); details in {log}"
            )
        if name is not None:
            on_progress(_PROGRESS[name])
        return True

    def _stand_upright(self, model: Path, images: Path, output: Path, log: Path) -> Path:
        """The model turned so that the scene's real up is COLMAP's up; as is if unknown."""
        rotations = read_camera_rotations(model / "images.bin")
        orientations = {name: read_exif_orientation(images / name) for name in rotations}
        up = scene_up(rotations, orientations)
        if up is None or sum(a * b for a, b in zip(up, TARGET_UP, strict=True)) > 0.9998:
            return model  # photos disagree, or already upright (within about 1 degree)
        output.mkdir(parents=True)
        transform = output / "upright.txt"
        transform.write_text(similarity_file_text(rotation_between(up, TARGET_UP)))
        self._step(
            None,
            log,
            lambda _p: None,
            "model_transformer",
            "--input_path", model,
            "--output_path", output,
            "--transform_path", transform,
        )  # fmt: skip
        return output

    @staticmethod
    def _largest_model(sparse: Path) -> tuple[Path, int]:
        """The model with the most placed photos (COLMAP can split a scene into several)."""
        best: tuple[Path, int] = (sparse / "0", 0)
        for model in sorted(p for p in sparse.iterdir() if p.is_dir()):
            placed = _placed_photo_count(model / "images.bin")
            if placed > best[1]:
                best = (model, placed)
        return best


def _no_starting_pair(log: Path) -> bool:
    """COLMAP found no two photos seeing enough of the same things to start from."""
    try:
        tail = log.read_text(encoding="utf-8", errors="replace")[-20_000:]
    except OSError:
        return False
    return "No good initial image pair found" in tail or "no initial pair" in tail


def _placed_photo_count(images_bin: Path) -> int:
    """Number of registered images: the first 8 bytes of COLMAP's images.bin."""
    try:
        with images_bin.open("rb") as file:
            header = file.read(8)
    except FileNotFoundError:
        return 0
    return struct.unpack("<Q", header)[0] if len(header) == 8 else 0
