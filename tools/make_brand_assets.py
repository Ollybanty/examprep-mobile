#!/usr/bin/env python3
"""Generate ExamPrep NG brand assets from the user's real attached logo.

The attachment is a transparent PNG containing the full lockup: the 3D cap,
tassel and orbit above the "ExamPrep NG" wordmark and tagline. This script
keeps only the mark, drops the text/flourish, and recolours the real pixels
to the brand teal palette. It also accepts a plain JPEG hero render and
removes its blue background with a fitted polynomial surface.

NumPy and Pillow only; no OpenCV dependency.

Usage:
  python3 tools/make_brand_assets.py [path/to/logo.png|jpg]

With no argument it uses tools/logo-source.png, the extracted attachment.
"""

from __future__ import annotations

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
DEFAULT_SOURCE = Path(__file__).resolve().parent / "logo-source.png"

TEAL = (0, 184, 169)
TEAL_DEEP = (0, 133, 122)
HILITE = (244, 247, 246)
INK = (10, 10, 10)


def _components(mask: np.ndarray) -> list[list[tuple[int, int]]]:
    """4-connected components of a boolean mask, largest first."""
    height, width = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    found: list[list[tuple[int, int]]] = []
    ys, xs = np.where(mask)
    for y, x in zip(ys, xs):
        if seen[y, x]:
            continue
        queue = deque([(int(y), int(x))])
        seen[y, x] = True
        points: list[tuple[int, int]] = []
        while queue:
            cy, cx = queue.popleft()
            points.append((cy, cx))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < height and 0 <= nx < width and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    queue.append((ny, nx))
        found.append(points)
    return sorted(found, key=len, reverse=True)


def _cutout_alpha(rgb: np.ndarray, alpha: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Use a supplied alpha cutout; keep the cap, drop wordmark and tagline."""
    height = alpha.shape[0]
    components = _components(alpha > 60 / 255.0)
    mark_parts = [
        points
        for points in components
        if len(points) >= 400
        and max(p[0] for p in points) < int(0.59 * height)
    ]
    if not mark_parts:
        raise ValueError("No cap-sized elements found in the cutout")
    xs = [p[1] for points in mark_parts for p in points]
    ys = [p[0] for points in mark_parts for p in points]
    box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
    return rgb[box[1] : box[3], box[0] : box[2]], alpha[box[1] : box[3], box[0] : box[2]]


def _background(rgb: np.ndarray, exclude: tuple[int, int, int, int]) -> np.ndarray:
    """Fit a smooth polynomial surface to a plain blue-gradient background."""
    height, width = rgb.shape[:2]
    yy, xx = np.mgrid[0:height, 0:width]
    x = xx / (width - 1) * 2 - 1
    y = yy / (height - 1) * 2 - 1
    features = np.stack(
        [
            np.ones_like(x),
            x,
            y,
            x * x,
            x * y,
            y * y,
            x**3,
            x * x * y,
            x * y * y,
            y**3,
        ],
        axis=-1,
    ).reshape(-1, 10)
    ex0, ey0, ex1, ey1 = exclude
    clean = ~((xx >= ex0) & (xx <= ex1) & (yy >= ey0) & (yy <= ey1))
    coefficients = np.linalg.lstsq(
        features[clean.ravel()], rgb.reshape(-1, 3)[clean.ravel()], rcond=None
    )[0]
    return (features @ coefficients).reshape(height, width, 3)


def _jpeg_alpha(rgb: np.ndarray) -> np.ndarray:
    """Fallback for a plain hero render: residual from the fitted background."""
    height, width = rgb.shape[:2]
    background = _background(rgb, (int(0.18 * width), int(0.34 * height),
                                   int(0.82 * width), int(0.62 * height)))
    residual = np.linalg.norm(rgb - background, axis=2)
    return np.clip((residual - 22.0) / 45.0, 0.0, 1.0)


def logo_from_image(path: Path, size: int = 1024) -> Image.Image:
    """Extract and recolour the real cap mark from the attached logo."""
    source = Image.open(path).convert("RGBA")
    rgb = np.asarray(source, dtype=np.float32)[..., :3]
    raw_alpha = np.asarray(source.getchannel("A"), dtype=np.float32) / 255.0

    if (raw_alpha < 0.05).mean() > 0.05:
        crop, alpha = _cutout_alpha(rgb, raw_alpha)
    else:
        alpha = _jpeg_alpha(rgb)
        height, width = rgb.shape[:2]
        crop = rgb[int(0.37 * height) : int(0.54 * height),
                   int(0.28 * width) : int(0.74 * width)]
        alpha = alpha[int(0.37 * height) : int(0.54 * height),
                      int(0.28 * width) : int(0.74 * width)]

    keep = alpha > 0.08
    if not keep.any():
        raise ValueError(f"No logo-like pixels found in {path}")

    luminance = crop @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    low, high = np.percentile(luminance[keep], [8, 94])
    tone = np.clip((luminance - low) / max(high - low, 1.0), 0.0, 1.0)

    deep = np.array(TEAL_DEEP, dtype=np.float32)
    teal = np.array(TEAL, dtype=np.float32)
    light = np.array(HILITE, dtype=np.float32)
    recoloured = np.zeros_like(crop)
    dark = tone < 0.6
    recoloured[dark] = deep + (teal - deep) * (tone[dark] / 0.6)[..., None]
    bright = ~dark
    recoloured[bright] = teal + (light - teal) * ((tone[bright] - 0.6) / 0.4)[..., None]

    rgba = np.zeros((*alpha.shape, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(recoloured, 0, 255).astype(np.uint8)
    rgba[..., 3] = (np.clip(alpha, 0, 1) * 255).astype(np.uint8)

    mark = Image.fromarray(rgba, "RGBA")
    box = mark.getbbox()
    if not box:
        raise ValueError(f"No logo-like pixels found in {path}")
    mark = mark.crop(box)
    side = max(mark.size)
    square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    square.alpha_composite(mark, ((side - mark.width) // 2, (side - mark.height) // 2))
    return square.resize((size, size), Image.Resampling.LANCZOS)


def fit(logo: Image.Image, canvas: tuple[int, int], padding: float = 0.14) -> Image.Image:
    """Place the transparent logo on a canvas, centred and aspect-preserved."""
    width, height = canvas
    side = int(min(width, height) * (1 - 2 * padding))
    fitted = logo.resize((side, side), Image.Resampling.LANCZOS)
    layer = Image.new("RGBA", canvas, (0, 0, 0, 0))
    layer.alpha_composite(fitted, ((width - side) // 2, (height - side) // 2))
    return layer


def icon(logo: Image.Image, size: int = 1024) -> Image.Image:
    base = Image.new("RGBA", (size, size), INK + (255,))
    base.alpha_composite(fit(logo, (size, size), padding=0.09))
    return base.convert("RGB")


def adaptive(logo: Image.Image, size: int = 1024) -> Image.Image:
    return fit(logo, (size, size), padding=0.19)


def splash(logo: Image.Image, size: tuple[int, int] = (1284, 2778)) -> Image.Image:
    base = Image.new("RGBA", size, INK + (255,))
    mark = fit(logo, (780, 780), padding=0.05)
    base.alpha_composite(mark, ((size[0] - 780) // 2, int(size[1] * 0.40)))
    return base.convert("RGB")


def main() -> None:
    source = Path(sys.argv[1]).expanduser().resolve() if len(sys.argv) > 1 else DEFAULT_SOURCE
    logo = logo_from_image(source)

    ASSETS.mkdir(parents=True, exist_ok=True)
    icon(logo).save(ASSETS / "icon.png", optimize=True)
    adaptive(logo).save(ASSETS / "adaptive-icon.png", optimize=True)
    icon(logo, 48).save(ASSETS / "favicon.png", optimize=True)
    splash(logo).save(ASSETS / "splash.png", optimize=True)
    fit(logo, (256, 256), padding=0.0).save(ASSETS / "brand-mark.png", optimize=True)

    print(f"Wrote icon assets from {source} to {ASSETS}")


if __name__ == "__main__":
    main()
