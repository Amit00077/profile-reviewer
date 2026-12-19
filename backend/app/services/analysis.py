"""Analysis pipeline: preprocess -> AI observations -> deterministic scoring -> result.

Also contains the multi-photo comparison, which reuses the single-photo pipeline
and ranks purely by presentation-quality scores (no identity comparison).
"""

from __future__ import annotations

import asyncio
import time

from app.providers.base import VisionProvider
from app.scoring_config import COMPARE_AI_CONCURRENCY
from app.schemas import AnalysisResult, CompareResult, ProviderInfo, RankedPhoto, VisionObservations
from app.services.image_processing import ProcessedImage, process_image
from app.services.scoring import score_photo


def build_result(
    filename: str, processed: ProcessedImage, observations: VisionObservations,
    provider: VisionProvider, started: float,
) -> AnalysisResult:
    """Steps 3-6: deterministic rules + scoring + safety overrides -> final result."""
    outcome = score_photo(observations, processed.metrics)
    return AnalysisResult(
        filename=filename,
        overall_score=outcome.score,
        total_points=outcome.total_points,
        verdict=outcome.verdict,
        summary=observations.summary or "The AI did not return a summary for this photo.",
        categories=outcome.categories,
        strengths=outcome.strengths,
        improvements=outcome.improvements,
        recommendations=outcome.recommendations,
        final=outcome.final,
        flags=outcome.flags,
        image=processed.metrics,
        observations=observations,
        provider=ProviderInfo(name=provider.name, model=provider.model),
        processing_ms=int((time.perf_counter() - started) * 1000),
    )


async def analyze_photo(
    data: bytes, filename: str, provider: VisionProvider, processed: ProcessedImage | None = None
) -> AnalysisResult:
    started = time.perf_counter()
    # 1. validation + deterministic image metrics
    processed = processed or await asyncio.to_thread(process_image, data, filename)
    # 2. AI visual observations (never a score)
    observations = await provider.analyze(processed.ai_bytes, processed.ai_mime)
    return build_result(filename, processed, observations, provider, started)


def _blocked(r: AnalysisResult) -> bool:
    """A safety / no-person override, which sinks a photo regardless of score."""
    return r.verdict.code == "not_recommended" and r.verdict.overridden


def rank_key(item: tuple[int, AnalysisResult]) -> tuple:
    """Higher is better. Safety overrides first, then score, then tie-breakers."""
    index, r = item
    by = {c.key: c.points for c in r.categories}
    return (
        not _blocked(r),
        r.overall_score,
        by.get("face_visibility", 0),
        by.get("sharpness", 0) + by.get("lighting", 0),
        -index,  # stable: earlier upload wins a perfect tie
    )


def _name(index: int, r: AnalysisResult) -> str:
    return f'Photo #{index + 1} ("{r.filename}")'


def _why_above(ia: int, a: AnalysisResult, ib: int, b: AnalysisResult) -> str:
    na, nb = _name(ia, a), _name(ib, b)
    if _blocked(b) and not _blocked(a):
        return f"{na} ranks above {nb} because the latter has a blocking issue: {b.verdict.reason}"
    diffs = [(ca.points - cb.points, ca.label) for ca, cb in zip(a.categories, b.categories)]
    better = [f"{label} (+{d:g} pts)" for d, label in sorted(diffs, key=lambda x: -x[0]) if d > 0][:3]
    worse = [f"{label} (+{-d:g} pts)" for d, label in sorted(diffs) if d < 0][:2]
    text = f"{na} ({a.overall_score:.1f}) ranks above {nb} ({b.overall_score:.1f})"
    if a.overall_score == b.overall_score and not better:
        text += " on tie-breakers (face visibility, then technical quality, then upload order)"
    elif better:
        text += f" mainly thanks to stronger {', '.join(better)}"
    if worse:
        text += f"; Photo #{ib + 1} is better on {', '.join(worse)}"
    return text + "."


def build_comparison(results: list[AnalysisResult]) -> CompareResult:
    ordered = sorted(enumerate(results), key=rank_key, reverse=True)
    comparisons = [
        _why_above(*ordered[i], *ordered[i + 1]) for i in range(len(ordered) - 1)
    ]
    ranking: list[RankedPhoto] = []
    for rank, (index, r) in enumerate(ordered, start=1):
        if rank == 1:
            reason = "Best presentation-quality score of this set." if len(ordered) > 1 else "Only photo analyzed."
        else:
            reason = comparisons[rank - 2]
        ranking.append(RankedPhoto(rank=rank, index=index, analysis=r, reason=reason))
    best_index, best = ordered[0]
    if best.verdict.code == "not_recommended":
        summary = (f"{_name(best_index, best)} scored highest ({best.overall_score:.1f}/10), but none of these photos is "
                   "recommended as a primary photo yet. Follow the improvement tips and try a retake.")
    else:
        summary = (f"Use {_name(best_index, best)} ({best.overall_score:.1f}/10, {best.verdict.label.lower()}) as your "
                   "primary photo. Ranking is based only on each photo's individual presentation-quality score.")
    return CompareResult(ranking=ranking, best_index=best_index, summary=summary, comparisons=comparisons)


async def compare_photos(files: list[tuple[bytes, str]], provider: VisionProvider) -> CompareResult:
    # Validate every file before spending any AI calls.
    processed = [await asyncio.to_thread(process_image, data, name) for data, name in files]
    limit = asyncio.Semaphore(COMPARE_AI_CONCURRENCY)

    async def limited(d: bytes, n: str, p: ProcessedImage) -> AnalysisResult:
        async with limit:
            return await analyze_photo(d, n, provider, p)

    results = await asyncio.gather(*(limited(d, n, p) for (d, n), p in zip(files, processed)))
    return build_comparison(list(results))
