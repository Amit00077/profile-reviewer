"""Deterministic scoring engine.

Input: AI observations (levels + evidence) and local image metrics.
Output: category points, flags, verdict, insights and recommendations.
No randomness, no AI-generated scores: the same inputs always give the same result.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app import scoring_config as cfg
from app.schemas import (
    CategoryScore,
    FinalRecommendation,
    Flag,
    ImageMetrics,
    Insight,
    Level,
    Observation,
    Recommendation,
    Verdict,
    VisionObservations,
)
from app.services.guidance import DEFAULT_TIPS, LEVEL_WORDS, WHY_IT_MATTERS

AI_CATEGORIES = ("face_visibility", "lighting", "sharpness", "expression", "composition", "background", "naturalness")


# ---------------------------------------------------------------------------
# Level helpers
# ---------------------------------------------------------------------------


def _idx(level: str) -> int:
    return cfg.LEVEL_ORDER.index(level)


def cap(level: str, maximum: str) -> str:
    """Return the lower of two levels."""
    return level if _idx(level) <= _idx(maximum) else maximum


def shift(level: str, steps: int) -> str:
    i = min(max(_idx(level) + steps, 0), len(cfg.LEVEL_ORDER) - 1)
    return cfg.LEVEL_ORDER[i]


def resolution_level(short_side: int) -> str:
    for minimum, level in cfg.RESOLUTION_LEVELS:
        if short_side >= minimum:
            return level
    return "very_poor"


def resolution_sharpness_cap(short_side: int) -> str | None:
    for below, level in cfg.RESOLUTION_SHARPNESS_CAPS:
        if short_side < below:
            return level
    return None


def blur_cap(variance: float) -> str | None:
    if variance < cfg.BLUR_VERY_BLURRY:
        return "poor"
    if variance < cfg.BLUR_SOFT:
        return "average"
    return None


# ---------------------------------------------------------------------------
# Category scoring
# ---------------------------------------------------------------------------


@dataclass
class _Cat:
    key: str
    observed: Level
    level: str
    evidence: str
    tip: str = ""
    source: str = "ai"
    adjustments: list[str] = field(default_factory=list)

    def apply_cap(self, maximum: str, reason: str) -> None:
        new = cap(self.level, maximum)
        if new != self.level:
            self.adjustments.append(f"{reason} (capped at {LEVEL_WORDS[maximum]}).")
            self.level = new


def _from_ai(key: str, ob: Observation) -> _Cat:
    if ob.level == Level.unknown:
        return _Cat(
            key, ob.level, cfg.UNKNOWN_LEVEL, ob.evidence, ob.tip,
            adjustments=[f"Could not be determined from the image, so it was scored conservatively as {LEVEL_WORDS[cfg.UNKNOWN_LEVEL]}."],
        )
    return _Cat(key, ob.level, ob.level.value, ob.evidence, ob.tip)


@dataclass
class ScoreOutcome:
    categories: list[CategoryScore]
    flags: list[Flag]
    total_points: float
    score: float
    verdict: Verdict
    strengths: list[Insight]
    improvements: list[Insight]
    recommendations: list[Recommendation]
    final: FinalRecommendation


def _score_categories(obs: VisionObservations, m: ImageMetrics) -> tuple[list[_Cat], list[Flag]]:
    flags: list[Flag] = []
    cats: dict[str, _Cat] = {k: _from_ai(k, getattr(obs, k)) for k in AI_CATEGORIES}
    short_side = min(m.width, m.height)

    # Rule 2/3: subject clarity and obstructions --------------------------------
    face = cats["face_visibility"]
    if obs.subject_count == "none":
        face.level = "very_poor"
        face.adjustments.append("No person is clearly visible, so face visibility earns no points.")
        flags.append(Flag(code="NO_PERSON", severity="critical", message="No person is clearly visible in this photo."))
    elif obs.subject_count == "multiple":
        face.apply_cap("average", "More than one person is visible, so it is unclear who the profile belongs to")
        cats["composition"].apply_cap("average", "Group photo: the main subject does not stand out")
        flags.append(Flag(
            code="MULTIPLE_PEOPLE", severity="warning",
            message="Multiple people are visible. Group photos are less suitable as a primary profile photo because the subject is unclear.",
        ))
    if obs.face_obstructed == "yes":
        before = face.level
        face.level = shift(face.level, -1)
        if face.level != before:
            what = f" ({obs.obstruction_description})" if obs.obstruction_description else ""
            face.adjustments.append(f"Part of the face is obstructed{what}, lowering face visibility by one level.")

    # Rule 1: sunglasses are explained, not automatically penalized -----------
    if obs.sunglasses == "yes":
        cats["expression"].adjustments.append(
            "Sunglasses hide the eyes, so eye contact can't be judged. No automatic penalty was applied; the score reflects the visible expression only."
        )
        flags.append(Flag(code="SUNGLASSES", severity="info", message="Sunglasses hide your eyes. That's fine for some photos, but a primary photo usually works better when your eyes are visible."))

    # Lighting: extreme exposure measured locally ---------------------------
    light = cats["lighting"]
    if m.brightness < cfg.BRIGHTNESS_TOO_DARK:
        light.source = "hybrid"
        light.apply_cap("average", f"Measured average brightness is very low ({m.brightness:.0f}/255)")
    elif m.brightness > cfg.BRIGHTNESS_TOO_BRIGHT:
        light.source = "hybrid"
        light.apply_cap("average", f"Measured average brightness is very high ({m.brightness:.0f}/255), suggesting overexposure")

    # Rule 4: blur + resolution affect technical quality -----------------------
    sharp = cats["sharpness"]
    sharp.source = "hybrid"
    bc = blur_cap(m.blur_variance)
    if bc:
        sharp.apply_cap(bc, f"Blur check: low edge detail measured (Laplacian variance {m.blur_variance:.0f})")
        flags.append(Flag(code="BLUR_DETECTED", severity="warning", message="The image measures as soft or blurry."))
    rc = resolution_sharpness_cap(short_side)
    if rc:
        sharp.apply_cap(rc, f"Low resolution ({m.width}x{m.height}px)")
        flags.append(Flag(code="LOW_RESOLUTION", severity="warning", message=f"The image is only {m.width}x{m.height}px and may look soft on modern phones."))

    # Naturalness: heavy edits are capped -----------------------------------
    if obs.heavy_filter_or_edit == "yes":
        cats["naturalness"].apply_cap("average", "Heavy filters or editing are visible")

    # Dimensions: fully deterministic -----------------------------------------
    dim_level = resolution_level(short_side)
    dim = _Cat("dimensions", Level(dim_level), dim_level,
               f"{m.width}x{m.height}px ({m.megapixels} MP), aspect ratio {m.aspect_ratio:.2f}, {m.format}.",
               source="local")
    if not (cfg.ASPECT_RATIO_MIN <= m.aspect_ratio <= cfg.ASPECT_RATIO_MAX):
        dim.level = shift(dim.level, -1)
        dim.adjustments.append("Unusual aspect ratio: dating apps will crop this image heavily (lowered one level).")
    cats["dimensions"] = dim

    # Rule 10: safety --------------------------------------------------------
    s = obs.safety
    safety_map = {"none": "excellent", "minor": "average", "serious": "very_poor", "unknown": cfg.UNKNOWN_LEVEL}
    safety_obs = Level(safety_map[s.concern]) if s.concern != "unknown" else Level.unknown
    sc = _Cat("safety", safety_obs, safety_map[s.concern],
              s.description or ("No safety or privacy concerns were observed." if s.concern == "none" else ""))
    if s.concern == "unknown":
        sc.adjustments.append("Safety could not be confirmed, so it was scored conservatively.")
    elif s.concern == "minor":
        flags.append(Flag(code="PRIVACY_CONCERN", severity="warning",
                          message=f"Possible privacy or guideline concern: {s.description or ', '.join(s.categories)}"))
    elif s.concern == "serious":
        flags.append(Flag(code="SAFETY_VIOLATION", severity="critical",
                          message=f"Serious safety or moderation concern: {s.description or ', '.join(s.categories)}"))
    cats["safety"] = sc

    unknown = [k for k in AI_CATEGORIES if cats[k].observed == Level.unknown]
    if unknown:
        flags.append(Flag(code="UNKNOWN_OBSERVATIONS", severity="info",
                          message=f"Some aspects couldn't be determined and were scored conservatively: {', '.join(cfg.CATEGORY_LABELS[k] for k in unknown)}."))

    ordered = [cats[k] for k in cfg.CATEGORY_WEIGHTS]
    return ordered, flags


def _to_category_score(c: _Cat) -> CategoryScore:
    weight = cfg.CATEGORY_WEIGHTS[c.key]
    fraction = cfg.LEVEL_FRACTIONS[c.level]
    points = round(weight * fraction, 2)
    label = cfg.CATEGORY_LABELS[c.key]
    explanation = f"Rated {LEVEL_WORDS[c.level]}, earning {points:g} of {weight} points ({int(fraction * 100)}%)."
    if c.level in ("poor", "very_poor", "average"):
        explanation += " " + WHY_IT_MATTERS[c.key]
    return CategoryScore(
        key=c.key, label=label, weight=weight, observed_level=c.observed, level=c.level,
        fraction=fraction, points=points, explanation=explanation, evidence=c.evidence,
        adjustments=c.adjustments, source=c.source,
    )


# ---------------------------------------------------------------------------
# Verdict
# ---------------------------------------------------------------------------


def base_verdict(score: float) -> str:
    if score >= cfg.VERDICT_THRESHOLDS["recommended"]:
        return "recommended"
    if score >= cfg.VERDICT_THRESHOLDS["recommended_with_improvements"]:
        return "recommended_with_improvements"
    return "not_recommended"


def decide_verdict(score: float, flags: list[Flag], unknown_count: int) -> Verdict:
    code = base_verdict(score)
    codes = {f.code for f in flags}
    reason = {
        "recommended": f"A score of {score:.1f} meets the 8.0 threshold for a strong primary photo.",
        "recommended_with_improvements": f"A score of {score:.1f} is usable, but a few changes would strengthen it.",
        "not_recommended": f"A score of {score:.1f} is below the 6.0 threshold for a primary profile photo.",
    }[code]

    def override(new_code: str, why: str) -> Verdict:
        return Verdict(code=new_code, label=cfg.VERDICT_LABELS[new_code], reason=why, overridden=True)

    if "SAFETY_VIOLATION" in codes:
        return override("not_recommended", "A serious safety or moderation concern was detected. This overrides the score: the photo shouldn't be used until the issue is removed.")
    if "NO_PERSON" in codes:
        return override("not_recommended", "No person is clearly visible, so this can't work as a primary profile photo regardless of image quality.")
    if code == "recommended" and "MULTIPLE_PEOPLE" in codes:
        return override("recommended_with_improvements", f"The score is {score:.1f}, but it's a group photo. Use a solo photo as your primary so viewers know who the profile belongs to.")
    if code == "recommended" and unknown_count >= cfg.MAX_UNKNOWN_BEFORE_CAP:
        return override("recommended_with_improvements", f"The score is {score:.1f}, but {unknown_count} aspects couldn't be assessed, so we can't fully recommend it.")
    return Verdict(code=code, label=cfg.VERDICT_LABELS[code], reason=reason)


# ---------------------------------------------------------------------------
# Insights, recommendations, target range
# ---------------------------------------------------------------------------


def _insights(cats: list[CategoryScore]) -> tuple[list[Insight], list[Insight]]:
    by_weight = sorted(cats, key=lambda c: -c.weight)
    strengths = [
        Insight(category=c.key, title=f"{c.label}: {LEVEL_WORDS[c.level]}", detail=c.evidence or c.explanation)
        for c in by_weight
        if c.fraction >= 0.8 and c.observed_level != Level.unknown
    ]
    improvements = [
        Insight(category=c.key, title=f"{c.label}: {LEVEL_WORDS[c.level]}",
                detail=" ".join(x for x in [c.evidence, WHY_IT_MATTERS[c.key]] if x))
        for c in sorted(cats, key=lambda c: -(c.weight - c.points))
        if c.fraction <= 0.6 and c.observed_level != Level.unknown
    ]
    return strengths, improvements


def _recommendations(cats: list[CategoryScore], obs: VisionObservations, flags: list[Flag]) -> list[Recommendation]:
    tips = {k: getattr(obs, k).tip for k in AI_CATEGORIES}
    codes = {f.code for f in flags}
    recs: list[Recommendation] = []

    # Rule-driven actions first: they come from hard evidence.
    if "SAFETY_VIOLATION" in codes or "PRIVACY_CONCERN" in codes:
        recs.append(Recommendation(category="safety", priority=0, action=DEFAULT_TIPS["safety"], reason=WHY_IT_MATTERS["safety"]))
    if "MULTIPLE_PEOPLE" in codes:
        recs.append(Recommendation(category="face_visibility", priority=0, action="Use a solo photo as your primary picture and keep group shots for later in your profile.", reason="With several people in frame, viewers can't tell who the profile belongs to."))
    if "BLUR_DETECTED" in codes:
        recs.append(Recommendation(category="sharpness", priority=0, action="Retake this photo: hold the phone steady (or use a timer), tap your face to focus and clean the lens.", reason="The blur check measured very little fine detail in this image."))

    covered = {r.category for r in recs}
    weak = sorted((c for c in cats if c.points < c.weight), key=lambda c: -(c.weight - c.points))
    for c in weak:
        if c.key in covered:
            continue
        tip = tips.get(c.key) or ""
        if c.fraction <= 0.6 and c.observed_level != Level.unknown:
            action = tip or DEFAULT_TIPS[c.key]
        elif tip:  # good-but-not-excellent: only suggest when the model saw something specific
            action = tip
        else:
            continue
        recs.append(Recommendation(category=c.key, priority=0, action=action, reason=f"{c.label} earned {c.points:g}/{c.weight} points."))
        covered.add(c.key)

    if "SUNGLASSES" in codes and "expression" not in covered:
        recs.append(Recommendation(category="expression", priority=0, action="Consider a primary photo without sunglasses so your eyes are visible.", reason="Visible eyes help viewers connect with a photo; sunglasses are fine elsewhere in your profile."))

    recs = recs[:6]
    for i, r in enumerate(recs, start=1):
        r.priority = i
    return recs


def _target_range(cats: list[CategoryScore], recs: list[Recommendation], total: float) -> tuple[float, float]:
    def gain(c: CategoryScore) -> float:
        return c.weight * cfg.LEVEL_FRACTIONS[shift(c.level, +1)] - c.points

    priority_keys = []
    for r in recs:
        if r.category not in priority_keys:
            priority_keys.append(r.category)
    by_key = {c.key: c for c in cats}
    low_gain = sum(gain(by_key[k]) for k in priority_keys[:3] if k in by_key)
    high_gain = sum(gain(c) for c in cats)
    low = min(10.0, round((total + low_gain) / 10, 1))
    high = min(10.0, round((total + high_gain) / 10, 1))
    return low, max(low, high)


def score_photo(obs: VisionObservations, metrics: ImageMetrics) -> ScoreOutcome:
    raw, flags = _score_categories(obs, metrics)
    cats = [_to_category_score(c) for c in raw]
    total = round(sum(c.points for c in cats), 2)
    score = round(total / 10, 1)
    unknown_count = sum(1 for c in raw if c.key in AI_CATEGORIES and c.observed == Level.unknown)
    verdict = decide_verdict(score, flags, unknown_count)
    strengths, improvements = _insights(cats)
    recs = _recommendations(cats, obs, flags)
    low, high = _target_range(cats, recs, total)
    label_of = {c.key: c.label for c in cats}
    priorities = []
    for r in recs:
        if label_of[r.category] not in priorities:
            priorities.append(label_of[r.category])
    final = FinalRecommendation(
        current_score=score,
        priorities=priorities[:3],
        target_low=max(score, low),
        target_high=max(score, high),
        note=(
            "This is an estimate based on raising each priority area by one quality level. "
            "It isn't a guarantee: a retake is a new photo and will be analyzed on its own merits."
        ),
    )
    return ScoreOutcome(cats, flags, total, score, verdict, strengths, improvements, recs, final)
