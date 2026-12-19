"""Single source of truth for scoring weights, level fractions and thresholds.

Change values here to tune the scoring engine; nothing else hardcodes them.
See docs/SCORING_METHODOLOGY.md for the rationale behind every number.
"""

from __future__ import annotations

# Category weights (points). Must sum to 100.
CATEGORY_WEIGHTS: dict[str, int] = {
    "face_visibility": 20,
    "lighting": 15,
    "sharpness": 15,
    "composition": 15,
    "expression": 10,
    "background": 10,
    "naturalness": 5,
    "dimensions": 5,
    "safety": 5,
}

CATEGORY_LABELS: dict[str, str] = {
    "face_visibility": "Face visibility & clarity",
    "lighting": "Lighting",
    "sharpness": "Sharpness & resolution",
    "composition": "Composition & framing",
    "expression": "Expression & eye contact",
    "background": "Background quality",
    "naturalness": "Authenticity & natural presentation",
    "dimensions": "Image dimensions",
    "safety": "Safety & moderation",
}

# Quality level -> share of the category weight that is earned.
LEVEL_FRACTIONS: dict[str, float] = {
    "excellent": 1.0,
    "good": 0.8,
    "average": 0.6,
    "poor": 0.3,
    "very_poor": 0.0,
}

# Ordered worst -> best; used to cap / upgrade levels deterministically.
LEVEL_ORDER: list[str] = ["very_poor", "poor", "average", "good", "excellent"]

# An "unknown" observation is scored conservatively as this level.
UNKNOWN_LEVEL = "average"
# If this many (or more) AI-observed categories are unknown, the verdict can be
# at best "recommended with improvements" because the evidence is too thin.
MAX_UNKNOWN_BEFORE_CAP = 3

# Verdict thresholds on the 0-10 score.
VERDICT_THRESHOLDS = {
    "recommended": 8.0,
    "recommended_with_improvements": 6.0,
}

VERDICT_LABELS = {
    "recommended": "Recommended",
    "recommended_with_improvements": "Recommended with improvements",
    "not_recommended": "Not recommended as a primary profile photo",
}

# --- Deterministic image-quality heuristics -------------------------------

# Blur: variance of a 3x3 Laplacian on a grayscale copy whose long side is
# normalised to BLUR_ANALYSIS_LONG_SIDE px. Lower variance = fewer edges = blurrier.
BLUR_ANALYSIS_LONG_SIDE = 1024
BLUR_VERY_BLURRY = 20.0  # below -> sharpness capped at "poor"
BLUR_SOFT = 50.0  # below -> sharpness capped at "average"

# Resolution, judged on the image's SHORT side (px).
RESOLUTION_LEVELS: list[tuple[int, str]] = [
    (1080, "excellent"),
    (720, "good"),
    (480, "average"),
    (320, "poor"),
    (0, "very_poor"),
]
# Below this short side, sharpness cannot be better than this level.
RESOLUTION_SHARPNESS_CAPS: list[tuple[int, str]] = [
    (320, "poor"),
    (480, "average"),
    (720, "good"),
]

# Width / height ratios considered comfortable for dating-app profile cards.
ASPECT_RATIO_MIN = 0.5  # taller than 1:2 gets cropped heavily
ASPECT_RATIO_MAX = 1.5  # wider than 3:2 gets cropped heavily

# Mean luminance (0-255) extremes that cap lighting at "average".
BRIGHTNESS_TOO_DARK = 40.0
BRIGHTNESS_TOO_BRIGHT = 230.0

# --- Upload limits ---------------------------------------------------------
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MIN_IMAGE_SIDE = 64  # smaller than this is not a usable photo at all
MAX_IMAGE_PIXELS = 60_000_000  # decompression-bomb guard
AI_IMAGE_LONG_SIDE = 1536  # image is downscaled to this before AI analysis
ALLOWED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_COMPARE_PHOTOS = 3
# Max simultaneous AI calls during a comparison (limits provider overload / 503s).
COMPARE_AI_CONCURRENCY = 2

assert sum(CATEGORY_WEIGHTS.values()) == 100, "Category weights must sum to 100"
