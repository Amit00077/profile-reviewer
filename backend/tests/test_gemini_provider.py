"""Gemini provider tests using httpx.MockTransport (no network, no real key)."""

import asyncio
import json

import httpx
import pytest

from app.errors import ProviderError
from app.providers.gemini import GeminiProvider
from tests.conftest import observations


def provider_with(handler):
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return GeminiProvider("test-key", "gemini-test", "https://example.invalid/v1beta", 5, client=client, retry_delays=(0, 0, 0))


def ok_body(text: str) -> dict:
    return {"candidates": [{"content": {"parts": [{"text": text}]}, "finishReason": "STOP"}]}


VALID_JSON = observations().model_dump_json()


def run(p):
    return asyncio.run(p.analyze(b"\xff\xd8fake", "image/jpeg"))


def test_valid_response_parsed_and_key_sent_in_header():
    seen = {}

    def handler(request: httpx.Request):
        seen["key"] = request.headers.get("x-goog-api-key")
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json=ok_body(VALID_JSON))

    obs = run(provider_with(handler))
    assert obs.subject_count == "one"
    assert seen["key"] == "test-key"
    assert "key=" not in seen["url"]  # never in the URL (would leak into logs)
    assert seen["body"]["generationConfig"]["responseMimeType"] == "application/json"
    assert "attractiveness" in seen["body"]["systemInstruction"]["parts"][0]["text"]


def test_invalid_json_retried_once_then_succeeds():
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        return httpx.Response(200, json=ok_body("{not json" if calls["n"] == 1 else VALID_JSON))

    assert run(provider_with(handler)).summary
    assert calls["n"] == 2


def test_invalid_json_twice_raises_without_fabricating():
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        return httpx.Response(200, json=ok_body('{"lighting": "bright"}'))

    with pytest.raises(ProviderError) as e:
        run(provider_with(handler))
    assert e.value.code == "INVALID_MODEL_RESPONSE"
    assert calls["n"] == 2


@pytest.mark.parametrize("status,code", [(401, "PROVIDER_AUTH_FAILED"), (404, "PROVIDER_MODEL_NOT_FOUND"),
                                         (429, "PROVIDER_RATE_LIMITED"), (503, "PROVIDER_UNAVAILABLE"),
                                         (400, "PROVIDER_ERROR")])
def test_http_errors_mapped(status, code):
    p = provider_with(lambda r: httpx.Response(status, json={"error": {"message": "API key test-key invalid"}}))
    with pytest.raises(ProviderError) as e:
        run(p)
    assert e.value.code == code
    assert "test-key" not in e.value.message


def test_timeout_mapped():
    def handler(request):
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(ProviderError) as e:
        run(provider_with(handler))
    assert e.value.code == "PROVIDER_TIMEOUT"


def test_safety_block_mapped_to_unsupported_content():
    p = provider_with(lambda r: httpx.Response(200, json={"promptFeedback": {"blockReason": "SAFETY"}}))
    with pytest.raises(ProviderError) as e:
        run(p)
    assert e.value.code == "CONTENT_BLOCKED"


def test_transient_503_is_retried_then_succeeds():
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        if calls["n"] < 3:
            return httpx.Response(503, json={"error": {"message": "overloaded"}})
        return httpx.Response(200, json=ok_body(VALID_JSON))

    assert run(provider_with(handler)).summary
    assert calls["n"] == 3


def test_transient_retries_are_bounded():
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        return httpx.Response(503, json={})

    with pytest.raises(ProviderError) as e:
        run(provider_with(handler))
    assert e.value.code == "PROVIDER_UNAVAILABLE"
    assert calls["n"] == 4  # 1 attempt + 3 retries


def test_auth_errors_are_not_retried():
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        return httpx.Response(401, json={})

    with pytest.raises(ProviderError):
        run(provider_with(handler))
    assert calls["n"] == 1
