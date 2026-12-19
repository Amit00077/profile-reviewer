"""Provider factory: picks the vision provider from settings."""

from __future__ import annotations

from app.errors import AppError
from app.providers.base import VisionProvider
from app.settings import Settings


def build_provider(settings: Settings) -> VisionProvider:
    name = settings.vision_provider.lower()
    if name == "gemini":
        if not settings.gemini_api_key:
            raise AppError(
                "MISSING_API_KEY",
                "AI analysis is not configured: GEMINI_API_KEY is missing on the server. "
                "Add it to backend/.env and restart the backend.",
                503,
            )
        from app.providers.gemini import GeminiProvider

        return GeminiProvider(
            api_key=settings.gemini_api_key,
            model=settings.gemini_model,
            api_base=settings.gemini_api_base,
            timeout=settings.ai_timeout_seconds,
        )
    raise AppError("UNKNOWN_PROVIDER", f"Unsupported VISION_PROVIDER '{settings.vision_provider}'.", 503)


def provider_configured(settings: Settings) -> bool:
    return settings.vision_provider.lower() == "gemini" and bool(settings.gemini_api_key)
