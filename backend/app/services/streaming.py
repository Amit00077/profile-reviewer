"""NDJSON progress streams for the analysis pipeline.

Each line is a JSON event emitted when a REAL pipeline milestone completes, so the
frontend's loading stages reflect actual backend progress, not timers:

  {"event": "stage", "stage": "image_checked", "index": 0, "metrics": {...}}
  {"event": "stage", "stage": "ai_started", ...}
  {"event": "stage", "stage": "observations_received", "index": 0}
  {"event": "stage", "stage": "scored", "index": 0}
  {"event": "result", "data": {...}}
  {"event": "error", "code": "...", "message": "..."}

File validation happens BEFORE the stream opens, so invalid uploads still get a
normal HTTP error status.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from collections.abc import AsyncIterator

from app.errors import AppError
from app.providers.base import VisionProvider
from app.scoring_config import COMPARE_AI_CONCURRENCY
from app.services.analysis import build_comparison, build_result
from app.services.image_processing import ProcessedImage

log = logging.getLogger(__name__)


def _line(payload: dict) -> bytes:
    return (json.dumps(payload) + "\n").encode()


def _stage(stage: str, index: int = 0, **extra) -> bytes:
    return _line({"event": "stage", "stage": stage, "index": index, **extra})


def _error(exc: Exception) -> bytes:
    if isinstance(exc, AppError):
        return _line({"event": "error", "code": exc.code, "message": exc.message, "details": exc.details})
    log.exception("Unhandled error during streamed analysis", exc_info=exc)
    return _line({"event": "error", "code": "INTERNAL_ERROR", "message": "Something went wrong on our side. Please try again."})


async def analyze_events(
    filename: str, processed: ProcessedImage, provider: VisionProvider, started: float
) -> AsyncIterator[bytes]:
    yield _stage("image_checked", metrics=processed.metrics.model_dump())
    yield _stage("ai_started")
    try:
        observations = await provider.analyze(processed.ai_bytes, processed.ai_mime)
        yield _stage("observations_received")
        result = build_result(filename, processed, observations, provider, started)
        yield _stage("scored")
        yield _line({"event": "result", "data": result.model_dump(mode="json")})
    except Exception as exc:  # noqa: BLE001 - converted to a safe error event
        yield _error(exc)


async def compare_events(
    items: list[tuple[str, ProcessedImage]], provider: VisionProvider, started: float
) -> AsyncIterator[bytes]:
    for i, (_, processed) in enumerate(items):
        yield _stage("image_checked", index=i, metrics=processed.metrics.model_dump())
    yield _stage("ai_started", index=-1)

    limit = asyncio.Semaphore(COMPARE_AI_CONCURRENCY)

    async def run(i: int, name: str, processed: ProcessedImage):
        async with limit:
            obs = await provider.analyze(processed.ai_bytes, processed.ai_mime)
        return i, build_result(name, processed, obs, provider, started)

    tasks = [asyncio.create_task(run(i, n, p)) for i, (n, p) in enumerate(items)]
    results = [None] * len(items)
    try:
        for fut in asyncio.as_completed(tasks):
            i, result = await fut
            results[i] = result
            yield _stage("observations_received", index=i)
        comparison = build_comparison(results)  # type: ignore[arg-type]
        yield _stage("scored", index=-1)
        yield _line({"event": "result", "data": comparison.model_dump(mode="json")})
    except Exception as exc:  # noqa: BLE001
        for t in tasks:
            t.cancel()
        yield _error(exc)
