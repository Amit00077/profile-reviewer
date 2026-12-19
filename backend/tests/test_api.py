"""HTTP-level tests with the provider dependency replaced by a controlled fake."""

from app.errors import ProviderError
from app.main import app, get_provider
from app.services.analysis import build_comparison
from tests.conftest import FakeProvider, make_image, observations


def post_one(client, data, name="me.jpg", mime="image/jpeg"):
    return client.post("/api/analyze", files={"file": (name, data, mime)})


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "api_key" not in str(body).lower()


def test_analyze_success(client, fake_provider):
    r = post_one(client, make_image())
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["overall_score"] == 9.2
    assert body["verdict"]["code"] == "recommended"
    assert len(body["categories"]) == 9
    assert body["image"]["width"] == 1200
    assert body["observations"]["summary"]
    assert body["provider"]["name"] == "fake"
    assert fake_provider.calls == 1


def test_analyze_rejects_corrupt_without_calling_ai(client, fake_provider):
    r = post_one(client, b"garbage", "x.jpg")
    assert r.status_code == 422
    assert r.json()["code"] == "CORRUPT_IMAGE"
    assert fake_provider.calls == 0


def test_analyze_rejects_bad_type(client, fake_provider):
    r = post_one(client, b"hello", "notes.txt", "text/plain")
    assert r.status_code == 415
    assert r.json()["code"] == "INVALID_FILE_TYPE"


def test_analyze_missing_file(client, fake_provider):
    r = client.post("/api/analyze")
    assert r.status_code == 400
    assert r.json()["code"] == "BAD_REQUEST"


def test_missing_api_key_is_clear_config_error(client, monkeypatch):
    from app import main

    monkeypatch.setattr(main.get_settings(), "gemini_api_key", None)
    r = post_one(client, make_image())
    assert r.status_code == 503
    assert r.json()["code"] == "MISSING_API_KEY"
    assert "score" not in r.json()


def test_provider_errors_are_surfaced_not_faked(client):
    for err in [
        ProviderError("PROVIDER_TIMEOUT", "The AI analysis took too long.", 504),
        ProviderError("INVALID_MODEL_RESPONSE", "Unreadable.", 502),
    ]:
        app.dependency_overrides[get_provider] = lambda e=err: FakeProvider(error=e)
        r = post_one(client, make_image())
        assert r.status_code == err.status_code
        assert r.json()["code"] == err.code
        assert "overall_score" not in r.json()
    app.dependency_overrides.clear()


def test_unexpected_error_hides_internals(client):
    app.dependency_overrides[get_provider] = lambda: FakeProvider(error=RuntimeError("secret stack detail"))
    r = TestClientNoRaise().post("/api/analyze", files={"file": ("a.jpg", make_image(), "image/jpeg")})
    app.dependency_overrides.clear()
    assert r.status_code == 500
    assert "secret" not in r.text


def TestClientNoRaise():
    from fastapi.testclient import TestClient

    return TestClient(app, raise_server_exceptions=False)


# --- comparison --------------------------------------------------------------


class SequenceProvider(FakeProvider):
    """Returns a different controlled observation per call (order of upload)."""

    def __init__(self, sequence):
        super().__init__()
        self.sequence = sequence

    async def analyze(self, image_bytes, mime_type):
        self.calls += 1
        return self.sequence[self.calls - 1]


def test_compare_ranks_by_score(client):
    seq = [
        observations(lighting="poor", background="poor"),  # weakest
        observations(lighting="excellent", expression="excellent", composition="excellent"),  # best
        observations(),  # middle
    ]
    app.dependency_overrides[get_provider] = lambda: SequenceProvider(seq)
    files = [("files", (f"p{i}.jpg", make_image(), "image/jpeg")) for i in range(3)]
    r = client.post("/api/compare", files=files)
    app.dependency_overrides.clear()
    assert r.status_code == 200, r.text
    body = r.json()
    assert [p["index"] for p in body["ranking"]] == [1, 2, 0]
    assert [p["rank"] for p in body["ranking"]] == [1, 2, 3]
    assert body["best_index"] == 1
    scores = [p["analysis"]["overall_score"] for p in body["ranking"]]
    assert scores == sorted(scores, reverse=True)
    assert len(body["comparisons"]) == 2
    assert "ranks above" in body["comparisons"][0]
    assert "same person" not in r.text.lower()


def test_compare_rejects_wrong_count(client, fake_provider):
    r = client.post("/api/compare", files=[("files", ("a.jpg", make_image(), "image/jpeg"))])
    assert r.status_code == 400
    assert r.json()["code"] == "INVALID_PHOTO_COUNT"
    files = [("files", (f"p{i}.jpg", make_image(300, 300), "image/jpeg")) for i in range(4)]
    assert client.post("/api/compare", files=files).status_code == 400


def test_compare_validates_all_files_before_ai(client, fake_provider):
    files = [("files", ("ok.jpg", make_image(), "image/jpeg")), ("files", ("bad.jpg", b"junk", "image/jpeg"))]
    r = client.post("/api/compare", files=files)
    assert r.status_code == 422
    assert r.json()["details"]["filename"] == "bad.jpg"
    assert fake_provider.calls == 0


def test_safety_blocked_photo_ranks_last_even_with_high_score():
    import asyncio

    from app.services.analysis import analyze_photo

    unsafe = observations(lighting="excellent", safety={"concern": "serious", "categories": ["drugs"], "description": "Drug paraphernalia visible."})
    weaker = observations(lighting="average", background="average")
    a = asyncio.run(analyze_photo(make_image(), "unsafe.jpg", FakeProvider(unsafe)))
    b = asyncio.run(analyze_photo(make_image(), "weaker.jpg", FakeProvider(weaker)))
    assert a.overall_score > b.overall_score
    result = build_comparison([a, b])
    assert result.ranking[0].analysis.filename == "weaker.jpg"
    assert "blocking issue" in result.comparisons[0]


# --- streaming ---------------------------------------------------------------

import json  # noqa: E402


def events(response):
    return [json.loads(line) for line in response.text.strip().splitlines()]


def test_analyze_stream_emits_real_stages_then_result(client, fake_provider):
    r = client.post("/api/analyze/stream", files={"file": ("me.jpg", make_image(), "image/jpeg")})
    assert r.status_code == 200
    ev = events(r)
    stages = [e["stage"] for e in ev if e["event"] == "stage"]
    assert stages == ["image_checked", "ai_started", "observations_received", "scored"]
    assert ev[0]["metrics"]["width"] == 1200
    assert ev[-1]["event"] == "result"
    assert ev[-1]["data"]["overall_score"] == 9.2


def test_analyze_stream_invalid_file_is_http_error(client, fake_provider):
    r = client.post("/api/analyze/stream", files={"file": ("me.jpg", b"junk", "image/jpeg")})
    assert r.status_code == 422
    assert r.json()["code"] == "CORRUPT_IMAGE"


def test_analyze_stream_provider_error_becomes_error_event(client):
    app.dependency_overrides[get_provider] = lambda: FakeProvider(error=ProviderError("PROVIDER_TIMEOUT", "Too slow.", 504))
    r = client.post("/api/analyze/stream", files={"file": ("me.jpg", make_image(), "image/jpeg")})
    app.dependency_overrides.clear()
    ev = events(r)
    assert ev[-1] == {"event": "error", "code": "PROVIDER_TIMEOUT", "message": "Too slow.", "details": {}}
    assert not any(e["event"] == "result" for e in ev)


def test_compare_stream(client, fake_provider):
    files = [("files", (f"p{i}.jpg", make_image(), "image/jpeg")) for i in range(2)]
    r = client.post("/api/compare/stream", files=files)
    ev = events(r)
    assert sum(1 for e in ev if e.get("stage") == "observations_received") == 2
    assert ev[-1]["event"] == "result"
    assert len(ev[-1]["data"]["ranking"]) == 2


def test_identical_scores_tie_break_by_upload_order_and_use_photo_numbers():
    import asyncio

    from app.services.analysis import analyze_photo

    a = asyncio.run(analyze_photo(make_image(), "same.jpg", FakeProvider()))
    b = asyncio.run(analyze_photo(make_image(), "same.jpg", FakeProvider()))
    result = build_comparison([a, b])
    assert [r.index for r in result.ranking] == [0, 1]
    assert result.comparisons[0].startswith('Photo #1 ("same.jpg")')
    assert "tie-breakers" in result.comparisons[0]
