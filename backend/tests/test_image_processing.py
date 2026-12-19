import io

import pytest
from PIL import Image

from app import scoring_config as cfg
from app.errors import AppError
from app.services.image_processing import laplacian_variance, process_image, validate_upload
from tests.conftest import make_image


def test_valid_jpeg_metrics():
    p = process_image(make_image(1200, 1500), "me.jpg")
    m = p.metrics
    assert (m.width, m.height) == (1200, 1500)
    assert m.aspect_ratio == pytest.approx(0.8)
    assert m.megapixels == pytest.approx(1.8)
    assert m.format == "JPEG"
    assert 0 <= m.brightness <= 255


@pytest.mark.parametrize("fmt,name", [("PNG", "a.png"), ("WEBP", "a.webp")])
def test_png_and_webp_accepted(fmt, name):
    assert process_image(make_image(400, 400, fmt=fmt), name).metrics.format == fmt


def test_ai_copy_is_downscaled_jpeg_without_metadata():
    p = process_image(make_image(3000, 2000), "big.jpg")
    img = Image.open(io.BytesIO(p.ai_bytes))
    assert img.format == "JPEG"
    assert max(img.size) == cfg.AI_IMAGE_LONG_SIDE
    assert not img.info.get("exif")


def test_rejects_wrong_extension():
    with pytest.raises(AppError) as e:
        process_image(make_image(), "photo.gif")
    assert e.value.code == "INVALID_FILE_TYPE"


def test_rejects_real_gif_content_even_with_jpg_name():
    buf = io.BytesIO()
    Image.new("RGB", (200, 200)).save(buf, format="GIF")
    with pytest.raises(AppError) as e:
        process_image(buf.getvalue(), "sneaky.jpg")
    assert e.value.code == "INVALID_FILE_TYPE"


def test_rejects_too_large_file():
    with pytest.raises(AppError) as e:
        validate_upload(b"x" * (cfg.MAX_UPLOAD_BYTES + 1), "big.jpg")
    assert e.value.code == "FILE_TOO_LARGE"
    assert e.value.status_code == 413


def test_rejects_empty_file():
    with pytest.raises(AppError) as e:
        validate_upload(b"", "a.jpg")
    assert e.value.code == "EMPTY_FILE"


@pytest.mark.parametrize("payload", [b"not an image at all", make_image()[:500]])
def test_rejects_corrupt_or_truncated(payload):
    with pytest.raises(AppError) as e:
        process_image(payload, "broken.jpg")
    assert e.value.code == "CORRUPT_IMAGE"


def test_rejects_tiny_image():
    with pytest.raises(AppError) as e:
        process_image(make_image(40, 40), "tiny.png")
    assert e.value.code == "IMAGE_TOO_SMALL"


def test_blur_metric_orders_sharp_above_blurry():
    sharp = laplacian_variance(Image.open(io.BytesIO(make_image())))
    blurry = laplacian_variance(Image.open(io.BytesIO(make_image(blur=8))))
    assert sharp > cfg.BLUR_SOFT > cfg.BLUR_VERY_BLURRY > blurry


def test_transparent_png_is_flattened():
    buf = io.BytesIO()
    Image.new("RGBA", (300, 300), (0, 0, 0, 0)).save(buf, format="PNG")
    m = process_image(buf.getvalue(), "t.png").metrics
    assert m.brightness == pytest.approx(255, abs=1)  # transparent -> white, not black
