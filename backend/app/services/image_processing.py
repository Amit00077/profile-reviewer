"""Upload validation and deterministic image-quality measurements (Pillow only).

Everything happens in memory; nothing is written to disk.
"""

from __future__ import annotations

import io
import os
from dataclasses import dataclass

from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError

from app import scoring_config as cfg
from app.errors import AppError, corrupt_image, file_too_large, invalid_file_type
from app.schemas import ImageMetrics

Image.MAX_IMAGE_PIXELS = cfg.MAX_IMAGE_PIXELS

# 3x3 four-neighbour Laplacian. offset=128 keeps negative responses representable
# in 8 bits (values are clipped to 0..255, documented in SCORING_METHODOLOGY.md).
_LAPLACIAN = ImageFilter.Kernel((3, 3), [0, 1, 0, 1, -4, 1, 0, 1, 0], scale=1, offset=128)


@dataclass
class ProcessedImage:
    metrics: ImageMetrics
    ai_bytes: bytes  # re-encoded JPEG with all metadata (EXIF/GPS) stripped
    ai_mime: str = "image/jpeg"


def validate_upload(data: bytes, filename: str | None) -> None:
    """Cheap checks before decoding: presence, extension and size."""
    if not data:
        raise AppError("EMPTY_FILE", "The uploaded file is empty.", 400)
    ext = os.path.splitext(filename or "")[1].lower()
    if ext and ext not in cfg.ALLOWED_EXTENSIONS:
        raise invalid_file_type(filename)
    if len(data) > cfg.MAX_UPLOAD_BYTES:
        raise file_too_large(cfg.MAX_UPLOAD_BYTES // (1024 * 1024), filename)


def _decode(data: bytes, filename: str | None) -> Image.Image:
    """Verify the real content (not the extension) and return a loaded image."""
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            probe.verify()  # detects truncated / corrupted files
        if fmt not in cfg.ALLOWED_FORMATS:
            raise invalid_file_type(filename)
        img = Image.open(io.BytesIO(data))
        img.load()
        img.format = fmt
        return img
    except AppError:
        raise
    except Image.DecompressionBombError:
        raise AppError("IMAGE_TOO_LARGE", "This image has too many pixels to process safely.", 413)
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise corrupt_image(filename)


def laplacian_variance(img: Image.Image) -> float:
    """Variance-of-Laplacian focus measure (Pech-Pacheco et al., 2000)."""
    gray = img.convert("L")
    long_side = max(gray.size)
    if long_side > cfg.BLUR_ANALYSIS_LONG_SIDE:
        scale = cfg.BLUR_ANALYSIS_LONG_SIDE / long_side
        gray = gray.resize((max(1, round(gray.width * scale)), max(1, round(gray.height * scale))), Image.LANCZOS)
    lap = gray.filter(_LAPLACIAN)
    return float(ImageStat.Stat(lap).var[0])


def _prepare_for_ai(img: Image.Image) -> bytes:
    rgb = img.convert("RGB")
    rgb.thumbnail((cfg.AI_IMAGE_LONG_SIDE, cfg.AI_IMAGE_LONG_SIDE), Image.LANCZOS)
    buf = io.BytesIO()
    rgb.save(buf, format="JPEG", quality=90)  # no exif= argument -> metadata dropped
    return buf.getvalue()


def process_image(data: bytes, filename: str | None) -> ProcessedImage:
    validate_upload(data, filename)
    img = _decode(data, filename)
    fmt = img.format or "UNKNOWN"
    img = ImageOps.exif_transpose(img)  # respect phone orientation
    width, height = img.size
    if min(width, height) < cfg.MIN_IMAGE_SIDE:
        raise AppError(
            "IMAGE_TOO_SMALL",
            f"This image is too small to analyze (minimum {cfg.MIN_IMAGE_SIDE}px on each side).",
            422,
        )
    if img.mode not in ("RGB", "L"):
        # flatten transparency onto white so alpha does not distort statistics
        background = Image.new("RGB", img.size, (255, 255, 255))
        rgba = img.convert("RGBA")
        background.paste(rgba, mask=rgba.split()[-1])
        img = background

    stat = ImageStat.Stat(img.convert("L"))
    metrics = ImageMetrics(
        width=width,
        height=height,
        aspect_ratio=round(width / height, 3),
        megapixels=round(width * height / 1_000_000, 2),
        format=fmt,
        file_size_bytes=len(data),
        blur_variance=round(laplacian_variance(img), 1),
        brightness=round(stat.mean[0], 1),
        contrast=round(stat.stddev[0], 1),
    )
    return ProcessedImage(metrics=metrics, ai_bytes=_prepare_for_ai(img))
