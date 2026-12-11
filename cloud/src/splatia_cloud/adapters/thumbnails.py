"""Small JPEG versions of the photos, for the phone's photo grid."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageOps

from splatia_cloud.application.ports import ThumbnailUnavailableError

# Longest side in pixels: sharp on a phone grid, about 30 KB instead of several MB.
THUMBNAIL_SIZE = 384


class PillowThumbnailMaker:
    def __init__(self, size: int = THUMBNAIL_SIZE, quality: int = 80) -> None:
        self._size = size
        self._quality = quality

    def make(self, source: Path, target: Path) -> None:
        box = (self._size, self._size)
        target.parent.mkdir(parents=True, exist_ok=True)
        partial = target.with_name(target.name + ".partial")
        try:
            with Image.open(source) as image:
                # JPEG only: decode at a reduced scale, much faster on a 24-megapixel photo.
                image.draft("RGB", box)
                # Phones store portrait photos lying on their side, with an EXIF tag.
                upright = ImageOps.exif_transpose(image)
                upright.thumbnail(box)
                upright.convert("RGB").save(partial, "JPEG", quality=self._quality)
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            partial.unlink(missing_ok=True)
            raise ThumbnailUnavailableError(f"cannot read {source.name} as an image") from exc
        # Replace in one step: a request never gets a half-written thumbnail.
        partial.replace(target)
