"""Draws Splatia's icons: soft coloured splats forming an "S", like a gaussian-splat model.

Run from the repository root with any Python that has Pillow, e.g.
    cloud/.venv/Scripts/python.exe tools/make_icons.py
It rewrites the phone app's icons (mobile/assets) and the studio's (studio/build).
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SIZE = 1024

VIOLET = (124, 77, 255)
LIGHT_VIOLET = (182, 156, 255)
MAGENTA = (240, 98, 255)
PINK = (255, 140, 214)
BACKGROUND_CENTRE = (40, 26, 66)
BACKGROUND_EDGE = (14, 11, 22)

GRADIENT = [LIGHT_VIOLET, VIOLET, MAGENTA, PINK]


def _mix(t: float) -> tuple[int, int, int]:
    """Colour along the "S", from light violet (top) to pink (bottom)."""
    position = t * (len(GRADIENT) - 1)
    i = min(int(position), len(GRADIENT) - 2)
    f = position - i
    a, b = GRADIENT[i], GRADIENT[i + 1]
    return (round(a[0] + (b[0] - a[0]) * f), round(a[1] + (b[1] - a[1]) * f), round(a[2] + (b[2] - a[2]) * f))


def _s_path(count: int) -> list[tuple[float, float, float, tuple[int, int, int]]]:
    """Splats along two arcs: the top of the "S" turns left, the bottom turns right."""
    points: list[tuple[float, float]] = []
    half = count // 2
    for k in range(half):  # upper arc, from its right end over the top to the middle
        angle = math.radians(25 + (270 - 25) * k / (half - 1))
        points.append((0.5 + 0.16 * math.cos(angle), 0.345 - 0.155 * math.sin(angle)))
    for k in range(1, count - half + 1):  # lower arc, from the middle round to its left end
        angle = math.radians(90 - (90 + 155) * k / (count - half))
        points.append((0.5 + 0.16 * math.cos(angle), 0.655 - 0.155 * math.sin(angle)))
    last = len(points) - 1
    return [(x, y, 0.072 + 0.012 * math.sin(i * 1.7), _mix(i / last)) for i, (x, y) in enumerate(points)]


# The splats along the "S": centre x, centre y, radius (share of the size), colour.
SPLATS = _s_path(16)
# Small bright points around it, like the finest splats.
SPARKS = [(0.80, 0.30, 0.016), (0.19, 0.50, 0.014), (0.82, 0.70, 0.012), (0.26, 0.17, 0.011)]


def splats_layer(size: int, scale: float = 1.0, mono: bool = False) -> Image.Image:
    """The splats on a transparent square, drawn `scale` times the full size around the centre."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    for x, y, radius, colour in SPLATS:
        blob = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        cx = size / 2 + (x - 0.5) * size * scale
        cy = size / 2 + (y - 0.5) * size * scale
        r = radius * size * scale
        fill = (255, 255, 255, 235) if mono else (*colour, 235)
        # A slightly flattened, tilted splat: an ellipse blurred into a gaussian.
        ImageDraw.Draw(blob).ellipse((cx - r, cy - r * 0.8, cx + r, cy + r * 0.8), fill=fill)
        blob = blob.rotate(-25, center=(cx, cy), resample=Image.Resampling.BICUBIC)
        blob = blob.filter(ImageFilter.GaussianBlur(r * 0.22))
        layer = Image.alpha_composite(layer, blob)
    for x, y, radius in SPARKS:
        spark = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        cx = size / 2 + (x - 0.5) * size * scale
        cy = size / 2 + (y - 0.5) * size * scale
        r = radius * size * scale
        ImageDraw.Draw(spark).ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255, 235))
        layer = Image.alpha_composite(layer, spark.filter(ImageFilter.GaussianBlur(r * 0.35)))
    return layer


def background(size: int) -> Image.Image:
    """Dark violet, lighter in the middle."""
    image = Image.new("RGB", (size, size))
    pixels = image.load()
    assert pixels is not None
    half = size / 2
    for j in range(size):
        for i in range(size):
            d = min(1.0, math.hypot(i - half, j - half) / (half * 1.25))
            pixels[i, j] = tuple(
                round(c + (e - c) * d) for c, e in zip(BACKGROUND_CENTRE, BACKGROUND_EDGE, strict=True)
            )
    return image


def rounded(image: Image.Image, radius_share: float = 0.22) -> Image.Image:
    """Rounded corners, for the studio (Windows shows icons as they are)."""
    size = image.width
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), size * radius_share, fill=255)
    out = image.convert("RGBA")
    out.putalpha(ImageChops.multiply(mask, out.getchannel("A")))
    return out


def main() -> None:
    back = background(SIZE)
    full = Image.alpha_composite(back.convert("RGBA"), splats_layer(SIZE, 0.92))

    mobile = ROOT / "mobile" / "assets"
    # iOS rounds the corners itself and wants no transparency.
    full.convert("RGB").save(mobile / "icon.png")
    # Android: the system crops the layers to a circle or a squircle; keep the S in the middle.
    background(512).save(mobile / "android-icon-background.png")
    splats_layer(512, 0.62).save(mobile / "android-icon-foreground.png")
    splats_layer(432, 0.62, mono=True).save(mobile / "android-icon-monochrome.png")
    splats_layer(1024, 0.9).save(mobile / "splash-icon.png")
    rounded(full).resize((48, 48), Image.Resampling.LANCZOS).save(mobile / "favicon.png")

    studio = ROOT / "studio" / "build"
    studio.mkdir(exist_ok=True)
    icon = rounded(full)
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(studio / "icon.png")
    icon.save(studio / "icon.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])


if __name__ == "__main__":
    main()
