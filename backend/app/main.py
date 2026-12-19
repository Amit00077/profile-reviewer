"""FastAPI entry point: /api/health, /api/analyze, /api/compare."""

from __future__ import annotations

import asyncio
import logging
import time

from fastapi import Depends, FastAPI, File, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from app import scoring_config as cfg
from app.errors import AppError, file_too_large
from app.providers import build_provider, provider_configured
from app.providers.base import VisionProvider
from app.schemas import AnalysisResult, CompareResult, ErrorResponse, HealthResponse
from app.services.analysis import analyze_photo, compare_photos
from app.services.image_processing import process_image
from app.services.streaming import analyze_events, compare_events
from app.settings import get_settings

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("photoscore")

settings = get_settings()
app = FastAPI(
    title="DatePe PhotoScore API",
    version="1.0.0",
    description="Evaluates dating-profile photo PRESENTATION quality. Never rates appearance.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

_ERRORS = {422: {"model": ErrorResponse}, 413: {"model": ErrorResponse}, 415: {"model": ErrorResponse},
           502: {"model": ErrorResponse}, 503: {"model": ErrorResponse}, 504: {"model": ErrorResponse}}


@app.exception_handler(AppError)
async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code,
                        content=ErrorResponse(code=exc.code, message=exc.message, details=exc.details).model_dump())


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=400, content=ErrorResponse(
        code="BAD_REQUEST", message="The request was missing an image file.").model_dump())


@app.exception_handler(Exception)
async def unhandled_handler(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error")  # full trace stays in server logs only
    return JSONResponse(status_code=500, content=ErrorResponse(
        code="INTERNAL_ERROR", message="Something went wrong on our side. Please try again.").model_dump())


def get_provider() -> VisionProvider:
    return build_provider(get_settings())


async def _read_limited(upload: UploadFile) -> bytes:
    """Read at most MAX_UPLOAD_BYTES + 1 so huge uploads are rejected without buffering them."""
    data = await upload.read(cfg.MAX_UPLOAD_BYTES + 1)
    await upload.close()
    if len(data) > cfg.MAX_UPLOAD_BYTES:
        raise file_too_large(cfg.MAX_UPLOAD_BYTES // (1024 * 1024), upload.filename)
    return data


@app.get("/api/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    s = get_settings()
    return HealthResponse(status="ok", provider=s.vision_provider, model=s.gemini_model,
                          provider_configured=provider_configured(s))


@app.post("/api/analyze", response_model=AnalysisResult, responses=_ERRORS)
async def analyze(file: UploadFile = File(...), provider: VisionProvider = Depends(get_provider)) -> AnalysisResult:
    data = await _read_limited(file)
    return await analyze_photo(data, file.filename or "photo", provider)


async def _read_compare_files(files: list[UploadFile]) -> list[tuple[bytes, str]]:
    if not 2 <= len(files) <= cfg.MAX_COMPARE_PHOTOS:
        raise AppError("INVALID_PHOTO_COUNT", f"Please upload between 2 and {cfg.MAX_COMPARE_PHOTOS} photos to compare.", 400)
    items = []
    for i, f in enumerate(files):
        data = await _read_limited(f)
        items.append((data, f.filename or f"photo-{i + 1}"))
    return items


@app.post("/api/compare", response_model=CompareResult, responses=_ERRORS)
async def compare(files: list[UploadFile] = File(...), provider: VisionProvider = Depends(get_provider)) -> CompareResult:
    return await compare_photos(await _read_compare_files(files), provider)


# --- Streaming variants: same pipeline, plus real progress events (NDJSON) ---------

_NDJSON = "application/x-ndjson"


@app.post("/api/analyze/stream", responses=_ERRORS)
async def analyze_stream(file: UploadFile = File(...), provider: VisionProvider = Depends(get_provider)) -> StreamingResponse:
    started = time.perf_counter()
    data = await _read_limited(file)
    name = file.filename or "photo"
    processed = await asyncio.to_thread(process_image, data, name)  # invalid files -> normal HTTP error
    return StreamingResponse(analyze_events(name, processed, provider, started), media_type=_NDJSON)


@app.post("/api/compare/stream", responses=_ERRORS)
async def compare_stream(files: list[UploadFile] = File(...), provider: VisionProvider = Depends(get_provider)) -> StreamingResponse:
    started = time.perf_counter()
    items = await _read_compare_files(files)
    processed = [(n, await asyncio.to_thread(process_image, d, n)) for d, n in items]
    return StreamingResponse(compare_events(processed, provider, started), media_type=_NDJSON)
