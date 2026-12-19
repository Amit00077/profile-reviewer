"""Shared fixtures: deterministic synthetic images and a controlled fake provider.

The fake provider is used ONLY in tests to exercise the scoring engine with
controlled observations; production code never falls back to it.
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter

from app.main import app, get_provider
from app.providers.base import VisionProvider
from app.schemas import VisionObservations


def make_image(width=1200, height=1500, fmt="JPEG", blur=0.0) -> bytes:
    """Deterministic, detail-rich test pattern (stripes + shapes)."""
    img = Image.new("RGB", (width, height), (235, 230, 225))
    d = ImageDraw.Draw(img)
    for x in range(0, width, 16):
        d.line([(x, 0), (x, height)], fill=(40, 40, 60), width=2)
    for y in range(0, height, 24):
        d.line([(0, y), (width, y)], fill=(120, 80, 160), width=1)
    d.ellipse([width * 0.3, height * 0.2, width * 0.7, height * 0.6], fill=(200, 160, 140), outline=(20, 20, 20), width=4)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def observations(**overrides) -> VisionObservations:
    def ob(level="good", evidence="Clear observation.", tip=""):
        return {"level": level, "evidence": evidence, "tip": tip}

    base = {
        "face_visibility": ob("excellent", "Face is clearly visible and centered."),
        "lighting": ob("good", "Soft daylight from the side."),
        "sharpness": ob("excellent", "Subject is in sharp focus."),
        "expression": ob("good", "Relaxed smile, looking at the camera."),
        "composition": ob("good", "Head and shoulders framed at eye level."),
        "background": ob("excellent", "Plain light wall, no distractions."),
        "naturalness": ob("excellent", "No visible filters."),
        "subject_count": "one",
        "eyes_visible": "yes",
        "sunglasses": "no",
        "face_obstructed": "no",
        "obstruction_description": "",
        "heavy_filter_or_edit": "no",
        "safety": {"concern": "none", "categories": [], "description": ""},
        "summary": "A clear, well-lit solo portrait.",
    }
    for key, value in overrides.items():
        if isinstance(value, str) and key in ("face_visibility", "lighting", "sharpness", "expression",
                                              "composition", "background", "naturalness"):
            value = ob(value, f"{key} observed as {value}.")
        base[key] = value
    return VisionObservations.model_validate(base)


class FakeProvider(VisionProvider):
    name = "fake"
    model = "test-double"

    def __init__(self, obs: VisionObservations | None = None, error: Exception | None = None):
        self.obs = obs or observations()
        self.error = error
        self.calls = 0

    async def analyze(self, image_bytes: bytes, mime_type: str) -> VisionObservations:
        self.calls += 1
        if self.error:
            raise self.error
        return self.obs


@pytest.fixture
def fake_provider():
    provider = FakeProvider()
    app.dependency_overrides[get_provider] = lambda: provider
    yield provider
    app.dependency_overrides.clear()


@pytest.fixture
def client():
    return TestClient(app)
