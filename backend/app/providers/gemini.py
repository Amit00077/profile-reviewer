"""Google Gemini vision provider (REST generateContent via HTTPX)."""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import random

import httpx
from pydantic import ValidationError

from app.errors import ProviderError
from app.providers.base import FIELD_GUIDE, SYSTEM_PROMPT, VisionProvider
from app.schemas import VisionObservations

log = logging.getLogger(__name__)

_LEVELS = ["excellent", "good", "average", "poor", "very_poor", "unknown"]
_TRI = ["yes", "no", "unknown"]


def _obs() -> dict:
    return {
        "type": "OBJECT",
        "properties": {
            "level": {"type": "STRING", "enum": _LEVELS},
            "evidence": {"type": "STRING"},
            "tip": {"type": "STRING"},
        },
        "required": ["level", "evidence", "tip"],
    }


# OpenAPI-subset schema accepted by Gemini's `responseSchema`.
RESPONSE_SCHEMA: dict = {
    "type": "OBJECT",
    "properties": {
        "face_visibility": _obs(),
        "lighting": _obs(),
        "sharpness": _obs(),
        "expression": _obs(),
        "composition": _obs(),
        "background": _obs(),
        "naturalness": _obs(),
        "subject_count": {"type": "STRING", "enum": ["none", "one", "multiple", "unknown"]},
        "eyes_visible": {"type": "STRING", "enum": _TRI},
        "sunglasses": {"type": "STRING", "enum": _TRI},
        "face_obstructed": {"type": "STRING", "enum": _TRI},
        "obstruction_description": {"type": "STRING"},
        "heavy_filter_or_edit": {"type": "STRING", "enum": _TRI},
        "safety": {
            "type": "OBJECT",
            "properties": {
                "concern": {"type": "STRING", "enum": ["none", "minor", "serious", "unknown"]},
                "categories": {
                    "type": "ARRAY",
                    "items": {
                        "type": "STRING",
                        "enum": [
                            "explicit_or_sexual",
                            "weapon_or_violence",
                            "drugs",
                            "hateful_symbol",
                            "personal_info_visible",
                            "dangerous_activity",
                            "other",
                        ],
                    },
                },
                "description": {"type": "STRING"},
            },
            "required": ["concern", "categories", "description"],
        },
        "summary": {"type": "STRING"},
    },
    "required": [
        "face_visibility", "lighting", "sharpness", "expression", "composition", "background",
        "naturalness", "subject_count", "eyes_visible", "sunglasses", "face_obstructed",
        "obstruction_description", "heavy_filter_or_edit", "safety", "summary",
    ],
}


class InvalidModelOutput(Exception):
    pass


# Transient provider statuses (overload / rate limit) are retried with backoff.
TRANSIENT_STATUSES = {429, 500, 502, 503, 504}
RETRY_DELAYS_SECONDS = (2.0, 5.0, 10.0)  # three retries max, then a clear error


class GeminiProvider(VisionProvider):
    name = "gemini"

    def __init__(
        self, api_key: str, model: str, api_base: str, timeout: float,
        client: httpx.AsyncClient | None = None, retry_delays: tuple[float, ...] = RETRY_DELAYS_SECONDS,
    ):
        self._retry_delays = retry_delays
        self._api_key = api_key
        self.model = model
        self._url = f"{api_base.rstrip('/')}/models/{model}:generateContent"
        self._timeout = timeout
        self._client = client

    def _payload(self, image_bytes: bytes, mime_type: str) -> dict:
        return {
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"inlineData": {"mimeType": mime_type, "data": base64.b64encode(image_bytes).decode()}},
                        {"text": FIELD_GUIDE},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
                "responseSchema": RESPONSE_SCHEMA,
            },
        }

    async def _send(self, payload: dict, headers: dict) -> httpx.Response:
        """POST with bounded retries for transient statuses (overload, rate limit)."""
        for attempt, delay in enumerate((*self._retry_delays, None)):
            resp = await self._send_once(payload, headers)
            if resp.status_code not in TRANSIENT_STATUSES or delay is None:
                return resp
            wait = delay + random.uniform(0, delay / 2) if delay else 0  # jitter de-syncs parallel requests
            log.warning("Gemini transient HTTP %s, retry %d in %.1fs", resp.status_code, attempt + 1, wait)
            await asyncio.sleep(wait)
        return resp  # pragma: no cover - loop always returns

    async def _send_once(self, payload: dict, headers: dict) -> httpx.Response:
        try:
            if self._client is not None:
                resp = await self._client.post(self._url, json=payload, headers=headers, timeout=self._timeout)
            else:
                async with httpx.AsyncClient(timeout=self._timeout) as client:
                    resp = await client.post(self._url, json=payload, headers=headers)
        except httpx.TimeoutException:
            raise ProviderError("PROVIDER_TIMEOUT", "The AI analysis took too long. Please try again.", 504)
        except httpx.HTTPError:
            raise ProviderError("PROVIDER_UNAVAILABLE", "We couldn't reach the AI provider. Please try again shortly.", 502)
        return resp

    async def _post(self, payload: dict) -> dict:
        headers = {"x-goog-api-key": self._api_key, "Content-Type": "application/json"}
        resp = await self._send(payload, headers)

        if resp.status_code in (401, 403):
            log.warning("Gemini auth failure: HTTP %s", resp.status_code)
            raise ProviderError("PROVIDER_AUTH_FAILED", "The AI provider rejected the configured API key.", 502)
        if resp.status_code == 404:
            raise ProviderError("PROVIDER_MODEL_NOT_FOUND", "The configured AI model is not available.", 502)
        if resp.status_code == 429:
            raise ProviderError("PROVIDER_RATE_LIMITED", "The AI provider is busy (rate limit). Please wait a moment and retry.", 429)
        if resp.status_code in (500, 502, 503, 504):
            log.warning("Gemini unavailable after retries: HTTP %s", resp.status_code)
            raise ProviderError("PROVIDER_UNAVAILABLE", "The AI provider is temporarily overloaded. Please try again in a minute.", 503)
        if resp.status_code >= 400:
            # Log status only; the body may echo request details.
            log.warning("Gemini error: HTTP %s", resp.status_code)
            raise ProviderError("PROVIDER_ERROR", "The AI provider returned an error. Please try again.", 502)
        try:
            return resp.json()
        except ValueError:
            raise InvalidModelOutput("non-JSON HTTP body")

    @staticmethod
    def _extract(body: dict) -> VisionObservations:
        if body.get("promptFeedback", {}).get("blockReason"):
            raise ProviderError(
                "CONTENT_BLOCKED",
                "This image could not be analyzed because it may contain unsupported or unsafe content.",
                422,
            )
        candidates = body.get("candidates") or []
        if not candidates:
            raise InvalidModelOutput("no candidates")
        cand = candidates[0]
        if cand.get("finishReason") in ("SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY"):
            raise ProviderError(
                "CONTENT_BLOCKED",
                "This image could not be analyzed because it may contain unsupported or unsafe content.",
                422,
            )
        parts = cand.get("content", {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
        try:
            return VisionObservations.model_validate(json.loads(text))
        except (json.JSONDecodeError, ValidationError, TypeError) as exc:
            raise InvalidModelOutput(str(exc)[:200])

    async def analyze(self, image_bytes: bytes, mime_type: str) -> VisionObservations:
        payload = self._payload(image_bytes, mime_type)
        last_error = ""
        for attempt in range(2):  # one retry, only for malformed model output
            body = await self._post(payload)
            try:
                return self._extract(body)
            except InvalidModelOutput as exc:
                last_error = str(exc)
                log.warning("Invalid model output (attempt %d): %s", attempt + 1, last_error)
        raise ProviderError(
            "INVALID_MODEL_RESPONSE",
            "The AI returned an unreadable analysis twice. No score was generated. Please try again.",
            502,
        )
