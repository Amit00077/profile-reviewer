"""Pydantic models: AI observation contract and public API responses."""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

# ---------------------------------------------------------------------------
# AI observation contract (what the vision model must return)
# ---------------------------------------------------------------------------


class Level(str, Enum):
    excellent = "excellent"
    good = "good"
    average = "average"
    poor = "poor"
    very_poor = "very_poor"
    unknown = "unknown"


TriState = Literal["yes", "no", "unknown"]
SubjectCount = Literal["none", "one", "multiple", "unknown"]
SafetyLevel = Literal["none", "minor", "serious", "unknown"]
SafetyCategory = Literal[
    "explicit_or_sexual",
    "weapon_or_violence",
    "drugs",
    "hateful_symbol",
    "personal_info_visible",
    "dangerous_activity",
    "other",
]


def _clip(text: str | None, limit: int) -> str:
    return (text or "").strip()[:limit]


class Observation(BaseModel):
    model_config = ConfigDict(validate_assignment=True)

    level: Level = Level.unknown
    evidence: str = ""
    tip: str = ""

    @field_validator("evidence", "tip", mode="before")
    @classmethod
    def _limit(cls, v: str | None) -> str:
        return _clip(v, 400)


class SafetyObservation(BaseModel):
    concern: SafetyLevel = "unknown"
    categories: list[SafetyCategory] = Field(default_factory=list)
    description: str = ""

    @field_validator("description", mode="before")
    @classmethod
    def _limit(cls, v: str | None) -> str:
        return _clip(v, 400)


class VisionObservations(BaseModel):
    """Observations only. The model never provides a score."""

    face_visibility: Observation
    lighting: Observation
    sharpness: Observation
    expression: Observation
    composition: Observation
    background: Observation
    naturalness: Observation
    subject_count: SubjectCount = "unknown"
    eyes_visible: TriState = "unknown"
    sunglasses: TriState = "unknown"
    face_obstructed: TriState = "unknown"
    obstruction_description: str = ""
    heavy_filter_or_edit: TriState = "unknown"
    safety: SafetyObservation = Field(default_factory=SafetyObservation)
    summary: str = ""

    @field_validator("summary", "obstruction_description", mode="before")
    @classmethod
    def _limit(cls, v: str | None) -> str:
        return _clip(v, 600)


# ---------------------------------------------------------------------------
# Deterministic image metrics
# ---------------------------------------------------------------------------


class ImageMetrics(BaseModel):
    width: int
    height: int
    aspect_ratio: float
    megapixels: float
    format: str
    file_size_bytes: int
    blur_variance: float
    brightness: float
    contrast: float


# ---------------------------------------------------------------------------
# Public API response models
# ---------------------------------------------------------------------------

LevelName = Literal["excellent", "good", "average", "poor", "very_poor"]
Source = Literal["ai", "local", "hybrid"]
VerdictCode = Literal["recommended", "recommended_with_improvements", "not_recommended"]


class CategoryScore(BaseModel):
    key: str
    label: str
    weight: int
    observed_level: Level  # what the AI (or local check) observed, may be unknown
    level: LevelName  # the level actually used for scoring after rules
    fraction: float
    points: float
    explanation: str
    evidence: str
    adjustments: list[str] = Field(default_factory=list)
    source: Source


class Flag(BaseModel):
    code: str
    severity: Literal["info", "warning", "critical"]
    message: str


class Verdict(BaseModel):
    code: VerdictCode
    label: str
    reason: str
    overridden: bool = False


class Insight(BaseModel):
    category: str
    title: str
    detail: str


class Recommendation(BaseModel):
    category: str
    priority: int
    action: str
    reason: str


class FinalRecommendation(BaseModel):
    current_score: float
    priorities: list[str]
    target_low: float
    target_high: float
    note: str


class ProviderInfo(BaseModel):
    name: str
    model: str


class AnalysisResult(BaseModel):
    filename: str
    overall_score: float
    total_points: float
    max_points: int = 100
    verdict: Verdict
    summary: str
    categories: list[CategoryScore]
    strengths: list[Insight]
    improvements: list[Insight]
    recommendations: list[Recommendation]
    final: FinalRecommendation
    flags: list[Flag]
    image: ImageMetrics
    observations: VisionObservations
    provider: ProviderInfo
    processing_ms: int


class RankedPhoto(BaseModel):
    rank: int
    index: int  # position in the uploaded list (0-based)
    analysis: AnalysisResult
    reason: str


class CompareResult(BaseModel):
    ranking: list[RankedPhoto]
    best_index: int
    summary: str
    comparisons: list[str]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    provider: str
    model: str
    provider_configured: bool


class ErrorResponse(BaseModel):
    code: str
    message: str
    details: dict = Field(default_factory=dict)
