"""Scoring engine tests with controlled observations (no AI provider involved)."""

import pytest

from app import scoring_config as cfg
from app.schemas import ImageMetrics
from app.services.scoring import base_verdict, score_photo
from tests.conftest import observations


def metrics(width=1200, height=1500, blur=500.0, brightness=130.0) -> ImageMetrics:
    return ImageMetrics(width=width, height=height, aspect_ratio=round(width / height, 3),
                        megapixels=round(width * height / 1e6, 2), format="JPEG", file_size_bytes=1000,
                        blur_variance=blur, brightness=brightness, contrast=50)


def cat(outcome, key):
    return next(c for c in outcome.categories if c.key == key)


def test_weights_sum_to_100():
    assert sum(cfg.CATEGORY_WEIGHTS.values()) == 100


def test_all_excellent_scores_ten():
    obs = observations(lighting="excellent", expression="excellent", composition="excellent")
    out = score_photo(obs, metrics())
    assert out.total_points == 100
    assert out.score == 10.0
    assert out.verdict.code == "recommended"


def test_points_follow_level_fractions():
    # default observations: face 20, lighting good 12, sharp 15, expression good 8,
    # composition good 12, background 10, natural 5, dimensions 5, safety 5 = 92
    out = score_photo(observations(), metrics())
    assert cat(out, "lighting").points == pytest.approx(12)
    assert cat(out, "expression").points == pytest.approx(8)
    assert out.total_points == pytest.approx(92)
    assert out.score == 9.2


def test_every_category_has_weight_level_explanation_evidence():
    out = score_photo(observations(), metrics())
    assert [c.key for c in out.categories] == list(cfg.CATEGORY_WEIGHTS)
    for c in out.categories:
        assert c.weight == cfg.CATEGORY_WEIGHTS[c.key]
        assert c.explanation
        assert c.evidence


@pytest.mark.parametrize("score,expected", [
    (10.0, "recommended"), (8.0, "recommended"), (7.9, "recommended_with_improvements"),
    (6.0, "recommended_with_improvements"), (5.9, "not_recommended"), (0.0, "not_recommended"),
])
def test_verdict_thresholds(score, expected):
    assert base_verdict(score) == expected


def test_poor_photo_not_recommended():
    obs = observations(face_visibility="poor", lighting="poor", sharpness="poor", composition="poor",
                       background="poor", expression="average")
    out = score_photo(obs, metrics())
    assert out.score < 6
    assert out.verdict.code == "not_recommended"
    assert not out.verdict.overridden


def test_sunglasses_not_automatically_penalized():
    plain = score_photo(observations(), metrics())
    shades = score_photo(observations(sunglasses="yes", eyes_visible="no"), metrics())
    assert shades.total_points == plain.total_points
    assert any("eye contact can't be judged" in a for a in cat(shades, "expression").adjustments)
    assert any(f.code == "SUNGLASSES" for f in shades.flags)


def test_multiple_people_flagged_and_capped():
    out = score_photo(observations(subject_count="multiple"), metrics())
    assert cat(out, "face_visibility").level == "average"
    assert cat(out, "composition").level == "average"
    assert any(f.code == "MULTIPLE_PEOPLE" for f in out.flags)
    assert out.recommendations[0].action.startswith("Use a solo photo")


def test_group_photo_cannot_be_fully_recommended():
    obs = observations(subject_count="multiple", lighting="excellent", expression="excellent")
    out = score_photo(obs, metrics())
    assert out.score >= 8.0
    assert out.verdict.code == "recommended_with_improvements"
    assert out.verdict.overridden


def test_face_obstruction_reduces_face_points():
    out = score_photo(observations(face_obstructed="yes", obstruction_description="hand over mouth"), metrics())
    face = cat(out, "face_visibility")
    assert face.level == "good"
    assert "hand over mouth" in face.adjustments[0]


def test_blur_caps_sharpness_even_if_ai_says_excellent():
    out = score_photo(observations(), metrics(blur=10))
    assert cat(out, "sharpness").level == "poor"
    assert cat(out, "sharpness").source == "hybrid"
    assert any(f.code == "BLUR_DETECTED" for f in out.flags)


def test_low_resolution_caps_sharpness_and_dimensions():
    out = score_photo(observations(), metrics(width=300, height=400))
    assert cat(out, "sharpness").level == "poor"
    assert cat(out, "dimensions").level == "very_poor"
    assert any(f.code == "LOW_RESOLUTION" for f in out.flags)


def test_extreme_aspect_ratio_lowers_dimensions():
    out = score_photo(observations(), metrics(width=4000, height=1100))
    assert cat(out, "dimensions").level == "good"  # excellent resolution, lowered one level


def test_clean_simple_background_keeps_full_points():
    out = score_photo(observations(), metrics())
    assert cat(out, "background").points == cfg.CATEGORY_WEIGHTS["background"]


def test_missing_observation_scored_conservatively():
    out = score_photo(observations(lighting="unknown"), metrics())
    light = cat(out, "lighting")
    assert light.observed_level == "unknown"
    assert light.level == cfg.UNKNOWN_LEVEL
    assert any(f.code == "UNKNOWN_OBSERVATIONS" for f in out.flags)
    # unknowns are not reported as weaknesses with fabricated evidence
    assert all(i.category != "lighting" for i in out.improvements)


def test_many_unknowns_cap_verdict():
    obs = observations(lighting="unknown", expression="unknown", composition="unknown")
    out = score_photo(obs, metrics())
    assert out.score >= 8.0
    assert out.verdict.code == "recommended_with_improvements"


def test_serious_safety_overrides_verdict():
    obs = observations(safety={"concern": "serious", "categories": ["weapon_or_violence"], "description": "A firearm is visible."})
    out = score_photo(obs, metrics())
    assert out.score >= 8.0  # the image is otherwise strong...
    assert out.verdict.code == "not_recommended"  # ...but the override wins
    assert out.verdict.overridden
    assert cat(out, "safety").points == 0
    assert any(f.code == "SAFETY_VIOLATION" and f.severity == "critical" for f in out.flags)
    assert out.recommendations[0].category == "safety"


def test_minor_privacy_concern_warns_without_override():
    obs = observations(safety={"concern": "minor", "categories": ["personal_info_visible"], "description": "Licence plate visible."})
    out = score_photo(obs, metrics())
    assert any(f.code == "PRIVACY_CONCERN" for f in out.flags)
    assert not out.verdict.overridden


def test_no_person_overrides_verdict():
    out = score_photo(observations(subject_count="none"), metrics())
    assert out.verdict.code == "not_recommended"
    assert cat(out, "face_visibility").points == 0


def test_heavy_filter_caps_naturalness():
    out = score_photo(observations(heavy_filter_or_edit="yes"), metrics())
    assert cat(out, "naturalness").level == "average"


def test_dark_image_caps_lighting():
    out = score_photo(observations(lighting="excellent"), metrics(brightness=20))
    assert cat(out, "lighting").level == "average"


def test_recommendations_use_model_tips_for_weak_categories():
    obs = observations()
    obs.lighting.level = "poor"
    obs.lighting.tip = "Turn toward the window on your left."
    out = score_photo(obs, metrics())
    assert out.recommendations[0].category == "lighting"
    assert out.recommendations[0].action == "Turn toward the window on your left."


def test_target_range_is_bounded_and_not_below_current():
    out = score_photo(observations(lighting="poor", background="average"), metrics())
    f = out.final
    assert f.current_score == out.score
    assert out.score <= f.target_low <= f.target_high <= 10
    assert "isn't a guarantee" in f.note


def test_scoring_is_deterministic():
    a = score_photo(observations(lighting="average"), metrics())
    b = score_photo(observations(lighting="average"), metrics())
    assert a.total_points == b.total_points
    assert [c.model_dump() for c in a.categories] == [c.model_dump() for c in b.categories]
